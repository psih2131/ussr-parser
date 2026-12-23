import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import RabSpecRepository from '../../repositories/parser/rab_spec.js';
import ProfPereRepository from '../../repositories/parser/prof_pere.js';
import PovKvalRepository from '../../repositories/parser/pov_kval.js';
import AttestaciyaRepository from '../../repositories/parser/attestaciya.js';
import ApiErrors from '../exeptions/apiErrors.js';
import OpenAI from "openai";

const categoryDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../parser/data/category');

const loadCategoryList = (file, key) => {
    const data = JSON.parse(fs.readFileSync(path.join(categoryDir, file), 'utf8'));
    return data[key];
};

const RAB_CATEGORIES = loadCategoryList('rab.json', 'professions');
const PROF_CATEGORIES = loadCategoryList('prof.json', 'categories');
const KVAL_CATEGORIES = loadCategoryList('kval.json', 'categories');
const ATTEST_CATEGORIES = loadCategoryList('attest.json', 'categories');

const categoryPrompt = (items) => {
    const list = items
        .map((item) => `                - ${item.id_cat} | ${item.name} | ${item.slug}`)
        .join('\n');

    return `
                Отдельно определи категорию специализации и добавь поле верхнего уровня category (его не было во входе — это исключение из правила «ключи не добавляй»):
                {
                  "value": { "id_cat": number, "name": string, "slug": string } | null,
                  "weight": 17,
                  "description": "Категория специализации"
                }

                Техзадание для category:
                - Название специализации бери из title.value. Если title пустой — из seo.value.title.
                - Точного совпадения названия специализации с названием категории не требуется и не ищи его. Категория — общая группа, специализация — конкретная программа внутри неё. Слова в названиях могут быть совсем разными.
                - Подбирай только по смыслу: к какой сфере, профессии или отрасли относится программа. «Электромонтер по ремонту электрооборудования» подходит к «Электромонтер», «Главный бухгалтер» — к «Бухгалтерский учет», даже если таких слов в категории нет.
                - Если по смыслу подходит одна категория из списка — ставь её. Если одинаково подходят несколько или по смыслу не подходит ни одна — value: null. Случайную и просто похожую по словам не ставь.
                - В value скопируй id_cat, name и slug выбранной строки символ в символ. Числа, название и slug не меняй и не придумывай вне списка.
                - Категория одна или null. Не массив.

                Список категорий (id_cat | name | slug):
${list}`;
};

const RAB_CATEGORY_PROMPT = categoryPrompt(RAB_CATEGORIES);
const PROF_CATEGORY_PROMPT = categoryPrompt(PROF_CATEGORIES);
const KVAL_CATEGORY_PROMPT = categoryPrompt(KVAL_CATEGORIES);
const ATTEST_CATEGORY_PROMPT = categoryPrompt(ATTEST_CATEGORIES);

const bindCategory = (aiData, catalog) => {
    if (!aiData || typeof aiData !== 'object' || Array.isArray(aiData)) return aiData;

    const byId = new Map(catalog.map((item) => [item.id_cat, item]));
    const byName = new Map(catalog.map((item) => [item.name, item]));
    const raw = aiData.category?.value;
    const match = raw && typeof raw === 'object'
        ? byId.get(Number(raw.id_cat)) || byName.get(String(raw.name || '').trim()) || null
        : null;

    aiData.category = {
        value: match
            ? { id_cat: match.id_cat, name: match.name, slug: match.slug }
            : null,
        weight: 17,
        description: 'Категория специализации',
    };
    return aiData;
};

const parseAiJson = (content) => {
    const text = String(content).trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    return JSON.parse(text);
};

const WHAT_WAITING_FOR_PROMPT = `
                Отдельно сгенерируй новое поле верхнего уровня what_waiting_for (его не было во входе — это исключение из правила «ключи не добавляй»):
                {
                  "value": [
                    { "title": string, "text": string, "time": string|null }
                  ],
                  "weight": 15,
                  "description": "Что вас ждет на курсе"
                }

                Техзадание для what_waiting_for:
                - Ровно 5 карточек в value — не больше и не меньше.
                - Карточки — блоки программы курса «Что вас ждет на курсе» по смыслу входных данных (title, training, seo_text, учебный план в HTML, тарифы).
                - title — кратко, формат «Блок N. Название темы» (N от 1 до 5).
                - text — короткое описание 1–2 предложения: что изучают в блоке. Без воды и без рекламы.
                - time — срок блока строкой, например «20-30 часов», если часы можно вывести из данных; если нельзя — null. Не выдумывай точные часы без опоры на источник.
                - Темы должны относиться к этой профессии/программе, идти логично от основ к практике.
                - Не копируй дословно длинные куски seo_text; переформулируй кратко.`;

const FOR_WHO_PROMPT = `
                Отдельно сгенерируй новое поле верхнего уровня for_who (его не было во входе — это исключение из правила «ключи не добавляй»):
                {
                  "value": [
                    { "title": string }
                  ],
                  "weight": 16,
                  "description": "Для кого этот курс подходит"
                }

                Техзадание для for_who:
                - От 6 до 10 элементов в value (включительно).
                - Каждый элемент — короткая целевая аудитория именно этого курса.
                - title — максимум 1–4 слова, короткая подпись на карточке (дательный падеж или краткая группа).
                - Бери аудиторию только из содержимого входного JSON: title, training, tariffs, seo_text, footer_text, faq, price_variants. Кому курс реально адресован — по профессии, разряду, формату, документам, уровню («с нуля», повышение, переобучение и т.д.), если это следует из текста.
                - Не выдумывай аудитории «с потолка» и не подставляй чужие примеры, не связанные с этой программой.
                - На разных курсах списки должны отличаться; один и тот же набор на все страницы — ошибка.
                - Без описаний, без точек, без длинных фраз. Только короткий title.
                - Другие новые ключи верхнего уровня, кроме what_waiting_for, for_who и category, не добавляй.`;

const NO_CITY_PROMPT = `
                Правило по городам (обязательно для всех переписываемых и новых полей):
                - Не указывай конкретный город нигде: ни «в Москве», ни «в Санкт-Петербурге», ни другие города, регионы и локальные привязки вроде «по Москве», «для Москвы».
                - Формулируй нейтрально без локации: не «Курсы сварщика в Москве», а «Курсы сварщика»; не «обучение в Москве», а «обучение».
                - Убери город из title, seo title/og_title/og_description/meta_description, faq, footer_text, what_waiting_for, for_who и любых других переписываемых текстов.
                - Единственное исключение: сравнительные таблицы внутри seo_text.value (зарплаты/сравнение по городам и т.п.) — там названия городов в ячейках таблицы можно оставить. Вне таблиц в seo_text город тоже убирай.
                - В slug, og_url, sourceUrl и прочих запрещённых к правке полях город не трогай (их вставляешь без изменений).

                Правило по названию учебного центра:
                - Везде в переписываемых и новых полях заменяй «НЦПО» / «УЦ «НЦПО»» / «учебный центр «НЦПО»» и любые варианты написания НЦПО на «УЦЦР» (или «учебный центр «УЦЦР»», если в исходнике была полная формулировка с «учебный центр»).
                - Не оставляй НЦПО в title, seo, faq, seo_text, footer_text, what_waiting_for, for_who и остальных генерируемых текстах.
                - В запрещённых к правке полях (slug, og_url, sourceUrl и т.п.) название не трогай.`;

const EXTRA_AI_FIELDS_PROMPT = `${NO_CITY_PROMPT}
${WHAT_WAITING_FOR_PROMPT}
${FOR_WHO_PROMPT}`;

class AiService {
    constructor() {
        this.rabSpecRepository = new RabSpecRepository();
        this.profPereRepository = new ProfPereRepository();
        this.povKvalRepository = new PovKvalRepository();
        this.attestaciyaRepository = new AttestaciyaRepository();
        this.openai = new OpenAI({
            baseURL: 'https://api.deepseek.com',
            apiKey: process.env.AI_API_KEY_DEEPSEEK,
            timeout: 2 * 60 * 1000,
        });
        this.statusLoad = null;
        this.profPereStatusLoad = null;
        this.povKvalStatusLoad = null;
        this.attestaciyaStatusLoad = null;
    }

    getStatus() {
        return {
            statusLoad: this.statusLoad,
        };
    }

    getProfPereStatus() {
        return {
            statusLoad: this.profPereStatusLoad,
        };
    }

    getPovKvalStatus() {
        return {
            statusLoad: this.povKvalStatusLoad,
        };
    }

    getAttestaciyaStatus() {
        return {
            statusLoad: this.attestaciyaStatusLoad,
        };
    }

    async enrichAllRabSpec(limit = null) {
        if (this.statusLoad === 'loading') {
            return this.getStatus();
        }

        this.statusLoad = 'loading';

        this.runEnrichAll(limit)
            .then(() => {
                this.statusLoad = 'everything is loaded';
            })
            .catch((error) => {
                console.error(error);
                this.statusLoad = 'error loading';
            });

        return this.getStatus();
    }

    async enrichAllProfPere(limit = null) {
        if (this.profPereStatusLoad === 'loading') {
            return this.getProfPereStatus();
        }

        this.profPereStatusLoad = 'loading';

        this.runEnrichAllProfPere(limit)
            .then(() => {
                this.profPereStatusLoad = 'everything is loaded';
            })
            .catch((error) => {
                console.error(error);
                this.profPereStatusLoad = 'error loading';
            });

        return this.getProfPereStatus();
    }

    async enrichAllPovKval(limit = null) {
        if (this.povKvalStatusLoad === 'loading') {
            return this.getPovKvalStatus();
        }

        this.povKvalStatusLoad = 'loading';

        this.runEnrichAllPovKval(limit)
            .then(() => {
                this.povKvalStatusLoad = 'everything is loaded';
            })
            .catch((error) => {
                console.error(error);
                this.povKvalStatusLoad = 'error loading';
            });

        return this.getPovKvalStatus();
    }

    async enrichAllAttestaciya(limit = null) {
        if (this.attestaciyaStatusLoad === 'loading') {
            return this.getAttestaciyaStatus();
        }

        this.attestaciyaStatusLoad = 'loading';

        this.runEnrichAllAttestaciya(limit)
            .then(() => {
                this.attestaciyaStatusLoad = 'everything is loaded';
            })
            .catch((error) => {
                console.error(error);
                this.attestaciyaStatusLoad = 'error loading';
            });

        return this.getAttestaciyaStatus();
    }

    async enrichMissingRabSpec() {
        if (this.statusLoad === 'loading') {
            return this.getStatus();
        }

        this.statusLoad = 'loading';

        this.runEnrichMissing()
            .then(() => {
                this.statusLoad = 'everything is loaded';
            })
            .catch((error) => {
                console.error(error);
                this.statusLoad = 'error loading';
            });

        return this.getStatus();
    }

    async enrichMissingProfPere() {
        if (this.profPereStatusLoad === 'loading') {
            return this.getProfPereStatus();
        }

        this.profPereStatusLoad = 'loading';

        this.runEnrichMissingProfPere()
            .then(() => {
                this.profPereStatusLoad = 'everything is loaded';
            })
            .catch((error) => {
                console.error(error);
                this.profPereStatusLoad = 'error loading';
            });

        return this.getProfPereStatus();
    }

    async enrichMissingPovKval() {
        if (this.povKvalStatusLoad === 'loading') {
            return this.getPovKvalStatus();
        }

        this.povKvalStatusLoad = 'loading';

        this.runEnrichMissingPovKval()
            .then(() => {
                this.povKvalStatusLoad = 'everything is loaded';
            })
            .catch((error) => {
                console.error(error);
                this.povKvalStatusLoad = 'error loading';
            });

        return this.getPovKvalStatus();
    }

    async enrichMissingAttestaciya() {
        if (this.attestaciyaStatusLoad === 'loading') {
            return this.getAttestaciyaStatus();
        }

        this.attestaciyaStatusLoad = 'loading';

        this.runEnrichMissingAttestaciya()
            .then(() => {
                this.attestaciyaStatusLoad = 'everything is loaded';
            })
            .catch((error) => {
                console.error(error);
                this.attestaciyaStatusLoad = 'error loading';
            });

        return this.getAttestaciyaStatus();
    }

    async runEnrichAll(limit = null) {
        const posts = await this.rabSpecRepository.getAllWithPostData();
        await this.enrichPosts(posts, limit, (id, data) => this.deepseekRequest(id, data), 'пост');
    }

    async runEnrichMissing() {
        const posts = await this.rabSpecRepository.getMissingWithPostData();
        await this.enrichPosts(posts, null, (id, data) => this.deepseekRequest(id, data), 'пост');
    }

    async runEnrichAllProfPere(limit = null) {
        const posts = await this.profPereRepository.getAllWithPostData();
        await this.enrichPosts(posts, limit, (id, data) => this.deepseekRequestProfPere(id, data), 'prof-pere пост');
    }

    async runEnrichMissingProfPere() {
        const posts = await this.profPereRepository.getMissingWithPostData();
        await this.enrichPosts(posts, null, (id, data) => this.deepseekRequestProfPere(id, data), 'prof-pere пост');
    }

    async runEnrichAllPovKval(limit = null) {
        const posts = await this.povKvalRepository.getAllWithPostData();
        await this.enrichPosts(posts, limit, (id, data) => this.deepseekRequestPovKval(id, data), 'pov-kval пост');
    }

    async runEnrichMissingPovKval() {
        const posts = await this.povKvalRepository.getMissingWithPostData();
        await this.enrichPosts(posts, null, (id, data) => this.deepseekRequestPovKval(id, data), 'pov-kval пост');
    }

    async runEnrichAllAttestaciya(limit = null) {
        const posts = await this.attestaciyaRepository.getAllWithPostData();
        await this.enrichPosts(posts, limit, (id, data) => this.deepseekRequestAttestaciya(id, data), 'attestaciya пост');
    }

    async runEnrichMissingAttestaciya() {
        const posts = await this.attestaciyaRepository.getMissingWithPostData();
        await this.enrichPosts(posts, null, (id, data) => this.deepseekRequestAttestaciya(id, data), 'attestaciya пост');
    }

    async enrichPosts(posts, limit, request, label) {
        let processed = 0;

        for (const post of posts) {
            if (post.post_data == null || post.post_data === '') continue;
            if (limit != null && processed >= limit) break;

            processed += 1;
            try {
                await request(post.id, post.post_data);
            } catch (error) {
                console.error(`[ai] ${label} ${post.id}:`, error.message);
            }
        }
    }

    async testRequest(id, data) {
        const myHeaders = new Headers();
        myHeaders.append("Authorization", `Bearer ${process.env.AI_API_KEY}`);
        myHeaders.append("Content-Type", "application/json");

        const raw = JSON.stringify({
        "messages": [
            {
                "role": "system",
                "content": `Ты редактор текстов страниц рабочих специальностей. На входе один JSON страницы. Верни только валидный JSON, без markdown и без пояснений.

                Каждое поле верхнего уровня имеет вид { value, weight, description }.
                weight и description не меняй ни у одного поля. Ключи не добавляй и не удаляй, кроме обязательных новых полей what_waiting_for, for_who и category. null и пустые массивы оставь как есть.

                Ключевые слова бери только из исходного текста: название профессии, «обучение», «курсы», документы (удостоверение, свидетельство, корочка), формат (дистанционно, очно, практика), разряд, цену. Город в ключевые слова не включай и в переписанном тексте не оставляй (кроме таблиц в seo_text — см. правило по городам). Новые ключевые темы не придумывай. Эти слова в переписанном тексте оставь. Название профессии склоняй правильно.

                Перепиши заново каждое предложение в полях ниже. Формулировку меняй целиком. Замена одного слова («Обучение» на «Курсы») — это не переписывание, такой ответ не принимается. Дословное предложение из источника — ошибка. Ответ, где изменены только первые абзацы, а хвост скопирован, — ошибка.
                - title.value — весь текст
                - seo.value.title — весь текст
                - seo.value.og_title — весь текст
                - seo.value.og_description — весь текст, он не должен совпасть с источником
                - seo.value.meta_description — весь текст, он не должен совпасть с источником
                - faq.value[].question — каждый вопрос, с первого элемента массива до последнего
                - faq.value[].answer — каждый ответ, каждое предложение, с первого элемента массива до последнего
                - seo_text.value — каждое предложение внутри HTML, включая последние абзацы и пункты списков
                - footer_text.value — каждое предложение внутри HTML, включая последние абзацы и цитату

                В seo_text.value и footer_text.value теги оставь те же: те же h2, h3, p, ul, ol, li, blockquote, то же число пунктов. Атрибуты тегов не добавляй. Меняется только текст между тегами, и меняется он весь.

                Число вопросов в faq.value не меняй, порядок не меняй.

                Факты не добавляй и не выбрасывай: документы, законы, номера статей, даты, сроки, разряды, часы, цены, название учебного центра, числа. Город из переписываемых полей убери (кроме сравнительных таблиц в seo_text). Слова не коверкай и не подменяй кириллицу латиницей. «Свидетельство» остаётся «свидетельством».

                Поля ниже вставь символ в символ, без правок и без опечаток:
                - skip
                - sourceUrl.value
                - seo.value.slug, seo.value.og_url, seo.value.og_type, seo.value.og_image
                - price целиком
                - training целиком
                - tariffs целиком
                - popular, recommended, recommend, price_variants целиком
${EXTRA_AI_FIELDS_PROMPT}
${RAB_CATEGORY_PROMPT}`
            },
            {
                "role": "user",
                "content": `${JSON.stringify(data)}

Перед ответом проверь: переписаны все элементы faq.value от первого до последнего, весь текст seo_text.value и footer_text.value, title.value, seo.value.title, og_title, og_description и meta_description. Совпадение предложения с источником — ошибка. Запрещённые поля вставлены без изменений. Поле what_waiting_for есть, в нём ровно 5 карточек. Поле for_who есть, в нём от 6 до 10 коротких title. В переписанных полях нет конкретного города (кроме сравнительных таблиц в seo_text). Везде вместо НЦПО стоит УЦЦР. Поле category есть: value — одна категория из переданного списка (id_cat, name, slug без изменений) либо null, если специализация ни к одной категории не подходит.`
            }
        ],
        "model": "grok-3-latest",
        "stream": false,
        "temperature": 0.8
        });

        const requestOptions = {
        method: "POST",
        headers: myHeaders,
        body: raw,
        redirect: "follow"
        };

        const response = await fetch("https://api.x.ai/v1/chat/completions", requestOptions);
        const result = await response.json();

        if (!response.ok) {
            const message = result?.error?.message || 'Нейросеть вернула ошибку';
            throw ApiErrors.BadRequest(message);
        }

        const content = result?.choices?.[0]?.message?.content;
        if (typeof content !== 'string' || !content.trim()) {
            throw ApiErrors.BadRequest('Нейросеть не вернула текст');
        }

        let aiData;
        try {
            aiData = parseAiJson(content);
        } catch {
            throw ApiErrors.BadRequest('Нейросеть вернула не JSON');
        }

        bindCategory(aiData, RAB_CATEGORIES);
        const updated = await this.rabSpecRepository.updateAiData(id, aiData);
        if (!updated) {
            throw ApiErrors.NotFound('Пост не найден');
        }

        return updated;
    }



    async deepseekRequest(id, data) {
        let completion;
        try {
            completion = await this.openai.chat.completions.create({
                messages: [
                    {
                        role: "system",
                        content: `Ты редактор текстов страниц рабочих специальностей. На входе один JSON страницы. Верни только валидный JSON, без markdown и без пояснений.

                Каждое поле верхнего уровня имеет вид { value, weight, description }.
                weight и description не меняй ни у одного поля. Ключи не добавляй и не удаляй, кроме обязательных новых полей what_waiting_for, for_who и category. null и пустые массивы оставь как есть.

                Ключевые слова бери только из исходного текста: название профессии, «обучение», «курсы», документы (удостоверение, свидетельство, корочка), формат (дистанционно, очно, практика), разряд, цену. Город в ключевые слова не включай и в переписанном тексте не оставляй (кроме таблиц в seo_text — см. правило по городам). Новые ключевые темы не придумывай. Эти слова в переписанном тексте оставь. Название профессии склоняй правильно.

                Перепиши заново каждое предложение в полях ниже. Формулировку меняй целиком. Замена одного слова («Обучение» на «Курсы») — это не переписывание, такой ответ не принимается. Дословное предложение из источника — ошибка. Ответ, где изменены только первые абзацы, а хвост скопирован, — ошибка.
                - title.value — весь текст
                - seo.value.title — весь текст
                - seo.value.og_title — весь текст
                - seo.value.og_description — весь текст, он не должен совпасть с источником
                - seo.value.meta_description — весь текст, он не должен совпасть с источником
                - faq.value[].question — каждый вопрос, с первого элемента массива до последнего
                - faq.value[].answer — каждый ответ, каждое предложение, с первого элемента массива до последнего
                - seo_text.value — каждое предложение внутри HTML, включая последние абзацы и пункты списков
                - footer_text.value — каждое предложение внутри HTML, включая последние абзацы и цитату

                В seo_text.value и footer_text.value теги оставь те же: те же h2, h3, p, ul, ol, li, blockquote, то же число пунктов. Атрибуты тегов не добавляй. Меняется только текст между тегами, и меняется он весь.

                Число вопросов в faq.value не меняй, порядок не меняй.

                Факты не добавляй и не выбрасывай: документы, законы, номера статей, даты, сроки, разряды, часы, цены, название учебного центра, числа. Город из переписываемых полей убери (кроме сравнительных таблиц в seo_text). Слова не коверкай и не подменяй кириллицу латиницей. «Свидетельство» остаётся «свидетельством».

                Поля ниже вставь символ в символ, без правок и без опечаток:
                - skip
                - sourceUrl.value
                - seo.value.slug, seo.value.og_url, seo.value.og_type, seo.value.og_image
                - price целиком
                - training целиком
                - tariffs целиком
                - popular, recommended, recommend, price_variants целиком
${EXTRA_AI_FIELDS_PROMPT}
${RAB_CATEGORY_PROMPT}`
                    },
                    {
                        role: "user",
                        content: `${JSON.stringify(data)}

Перед ответом проверь: переписаны все элементы faq.value от первого до последнего, весь текст seo_text.value и footer_text.value, title.value, seo.value.title, og_title, og_description и meta_description. Совпадение предложения с источником — ошибка. Запрещённые поля вставлены без изменений. Поле what_waiting_for есть, в нём ровно 5 карточек. Поле for_who есть, в нём от 6 до 10 коротких title. В переписанных полях нет конкретного города (кроме сравнительных таблиц в seo_text). Везде вместо НЦПО стоит УЦЦР. Поле category есть: value — одна категория из переданного списка (id_cat, name, slug без изменений) либо null, если специализация ни к одной категории не подходит.`
                    }
                ],
                model: "deepseek-flash",
                thinking: { type: "enabled" },
                reasoning_effort: "high",
                stream: false,
                temperature: 0.8,
            });
        } catch (error) {
            const message = error?.error?.message || error?.message || 'Нейросеть вернула ошибку';
            console.error(`[ai] DeepSeek пост ${id}:`, message);
            await this.rabSpecRepository.updateAiLoad(id, false);
            throw ApiErrors.BadRequest(message);
        }

        const content = completion?.choices?.[0]?.message?.content;
        console.log(`[ai] DeepSeek ответил, пост ${id}`);
        if (typeof content !== 'string' || !content.trim()) {
            await this.rabSpecRepository.updateAiLoad(id, false);
            throw ApiErrors.BadRequest('Нейросеть не вернула текст');
        }

        let aiData;
        try {
            aiData = parseAiJson(content);
        } catch {
            await this.rabSpecRepository.updateAiLoad(id, false);
            throw ApiErrors.BadRequest('Нейросеть вернула не JSON');
        }

        bindCategory(aiData, RAB_CATEGORIES);
        const updated = await this.rabSpecRepository.updateAiData(id, aiData);
        if (!updated) {
            throw ApiErrors.NotFound('Пост не найден');
        }

        return updated;
    }

    async deepseekRequestProfPere(id, data) {
        let completion;
        try {
            completion = await this.openai.chat.completions.create({
                messages: [
                    {
                        role: "system",
                        content: `Ты редактор текстов страниц профессиональной переподготовки. На входе один JSON страницы. Верни только валидный JSON, без markdown и без пояснений.

                Каждое поле верхнего уровня имеет вид { value, weight, description }.
                weight и description не меняй ни у одного поля. Ключи не добавляй и не удаляй, кроме обязательных новых полей what_waiting_for, for_who и category. null и пустые массивы оставь как есть.

                Ключевые слова бери только из исходного текста: название программы, «обучение», «курсы», «переподготовка», документы (диплом, удостоверение, свидетельство), формат (дистанционно, очно, практика), цену. Город в ключевые слова не включай и в переписанном тексте не оставляй (кроме таблиц в seo_text — см. правило по городам). Новые ключевые темы не придумывай. Эти слова в переписанном тексте оставь. Название программы склоняй правильно. Категорию бери только из списка профессиональной переподготовки ниже.

                Перепиши заново каждое предложение в полях ниже. Формулировку меняй целиком. Замена одного слова («Обучение» на «Курсы») — это не переписывание, такой ответ не принимается. Дословное предложение из источника — ошибка. Ответ, где изменены только первые абзацы, а хвост скопирован, — ошибка.
                - title.value — весь текст
                - seo.value.title — весь текст
                - seo.value.og_title — весь текст
                - seo.value.og_description — весь текст, он не должен совпасть с источником
                - seo.value.meta_description — весь текст, он не должен совпасть с источником
                - faq.value[].question — каждый вопрос, с первого элемента массива до последнего
                - faq.value[].answer — каждый ответ, каждое предложение, с первого элемента массива до последнего
                - seo_text.value — каждое предложение внутри HTML, включая последние абзацы и пункты списков
                - footer_text.value — каждое предложение внутри HTML, включая последние абзацы и цитату

                В seo_text.value и footer_text.value теги оставь те же: те же h2, h3, p, ul, ol, li, blockquote, то же число пунктов. Атрибуты тегов не добавляй. Меняется только текст между тегами, и меняется он весь.

                Число вопросов в faq.value не меняй, порядок не меняй.

                Факты не добавляй и не выбрасывай: документы, законы, номера статей, даты, сроки, часы, цены, название учебного центра, числа. Город из переписываемых полей убери (кроме сравнительных таблиц в seo_text). Слова не коверкай и не подменяй кириллицу латиницей.

                Поля ниже вставь символ в символ, без правок и без опечаток:
                - skip
                - sourceUrl.value
                - seo.value.slug, seo.value.og_url, seo.value.og_type, seo.value.og_image
                - price целиком
                - training целиком
                - tariffs целиком
                - popular, recommended, recommend, price_variants целиком
${EXTRA_AI_FIELDS_PROMPT}
${PROF_CATEGORY_PROMPT}`
                    },
                    {
                        role: "user",
                        content: `${JSON.stringify(data)}

Перед ответом проверь: переписаны все элементы faq.value от первого до последнего, весь текст seo_text.value и footer_text.value, title.value, seo.value.title, og_title, og_description и meta_description. Совпадение предложения с источником — ошибка. Запрещённые поля вставлены без изменений. Поле what_waiting_for есть, в нём ровно 5 карточек. Поле for_who есть, в нём от 6 до 10 коротких title. В переписанных полях нет конкретного города (кроме сравнительных таблиц в seo_text). Везде вместо НЦПО стоит УЦЦР. Поле category есть: value — одна категория из переданного списка (id_cat, name, slug без изменений) либо null, если специализация ни к одной категории не подходит.`
                    }
                ],
                model: "deepseek-flash",
                thinking: { type: "enabled" },
                reasoning_effort: "high",
                stream: false,
                temperature: 0.8,
            });
        } catch (error) {
            const message = error?.error?.message || error?.message || 'Нейросеть вернула ошибку';
            console.error(`[ai] DeepSeek prof-pere пост ${id}:`, message);
            await this.profPereRepository.updateAiLoad(id, false);
            throw ApiErrors.BadRequest(message);
        }

        const content = completion?.choices?.[0]?.message?.content;
        console.log(`[ai] DeepSeek ответил, prof-pere пост ${id}`);
        if (typeof content !== 'string' || !content.trim()) {
            await this.profPereRepository.updateAiLoad(id, false);
            throw ApiErrors.BadRequest('Нейросеть не вернула текст');
        }

        let aiData;
        try {
            aiData = parseAiJson(content);
        } catch {
            await this.profPereRepository.updateAiLoad(id, false);
            throw ApiErrors.BadRequest('Нейросеть вернула не JSON');
        }

        bindCategory(aiData, PROF_CATEGORIES);
        const updated = await this.profPereRepository.updateAiData(id, aiData);
        if (!updated) {
            throw ApiErrors.NotFound('Пост не найден');
        }

        return updated;
    }

    async deepseekRequestPovKval(id, data) {
        let completion;
        try {
            completion = await this.openai.chat.completions.create({
                messages: [
                    {
                        role: "system",
                        content: `Ты редактор текстов страниц повышения квалификации. На входе один JSON страницы. Верни только валидный JSON, без markdown и без пояснений.

                Каждое поле верхнего уровня имеет вид { value, weight, description }.
                weight и description не меняй ни у одного поля. Ключи не добавляй и не удаляй, кроме обязательных новых полей what_waiting_for, for_who и category. null и пустые массивы оставь как есть.

                Ключевые слова бери только из исходного текста: название программы, «обучение», «курсы», «повышение квалификации», документы (удостоверение, свидетельство), формат (дистанционно, очно, практика), цену. Город в ключевые слова не включай и в переписанном тексте не оставляй (кроме таблиц в seo_text — см. правило по городам). Новые ключевые темы не придумывай. Эти слова в переписанном тексте оставь. Название программы склоняй правильно. Категорию бери только из списка повышения квалификации ниже.

                Перепиши заново каждое предложение в полях ниже. Формулировку меняй целиком. Замена одного слова («Обучение» на «Курсы») — это не переписывание, такой ответ не принимается. Дословное предложение из источника — ошибка. Ответ, где изменены только первые абзацы, а хвост скопирован, — ошибка.
                - title.value — весь текст
                - seo.value.title — весь текст
                - seo.value.og_title — весь текст
                - seo.value.og_description — весь текст, он не должен совпасть с источником
                - seo.value.meta_description — весь текст, он не должен совпасть с источником
                - faq.value[].question — каждый вопрос, с первого элемента массива до последнего
                - faq.value[].answer — каждый ответ, каждое предложение, с первого элемента массива до последнего
                - seo_text.value — каждое предложение внутри HTML, включая последние абзацы и пункты списков
                - footer_text.value — каждое предложение внутри HTML, включая последние абзацы и цитату

                В seo_text.value и footer_text.value теги оставь те же: те же h2, h3, p, ul, ol, li, blockquote, то же число пунктов. Атрибуты тегов не добавляй. Меняется только текст между тегами, и меняется он весь.

                Число вопросов в faq.value не меняй, порядок не меняй.

                Факты не добавляй и не выбрасывай: документы, законы, номера статей, даты, сроки, часы, цены, название учебного центра, числа. Город из переписываемых полей убери (кроме сравнительных таблиц в seo_text). Слова не коверкай и не подменяй кириллицу латиницей.

                Поля ниже вставь символ в символ, без правок и без опечаток:
                - skip
                - sourceUrl.value
                - seo.value.slug, seo.value.og_url, seo.value.og_type, seo.value.og_image
                - price целиком
                - training целиком
                - tariffs целиком
                - popular, recommended, recommend, price_variants целиком
${EXTRA_AI_FIELDS_PROMPT}
${KVAL_CATEGORY_PROMPT}`
                    },
                    {
                        role: "user",
                        content: `${JSON.stringify(data)}

Перед ответом проверь: переписаны все элементы faq.value от первого до последнего, весь текст seo_text.value и footer_text.value, title.value, seo.value.title, og_title, og_description и meta_description. Совпадение предложения с источником — ошибка. Запрещённые поля вставлены без изменений. Поле what_waiting_for есть, в нём ровно 5 карточек. Поле for_who есть, в нём от 6 до 10 коротких title. В переписанных полях нет конкретного города (кроме сравнительных таблиц в seo_text). Везде вместо НЦПО стоит УЦЦР. Поле category есть: value — одна категория из переданного списка (id_cat, name, slug без изменений) либо null, если специализация ни к одной категории не подходит.`
                    }
                ],
                model: "deepseek-flash",
                thinking: { type: "enabled" },
                reasoning_effort: "high",
                stream: false,
                temperature: 0.8,
            });
        } catch (error) {
            const message = error?.error?.message || error?.message || 'Нейросеть вернула ошибку';
            console.error(`[ai] DeepSeek pov-kval пост ${id}:`, message);
            await this.povKvalRepository.updateAiLoad(id, false);
            throw ApiErrors.BadRequest(message);
        }

        const content = completion?.choices?.[0]?.message?.content;
        console.log(`[ai] DeepSeek ответил, pov-kval пост ${id}`);
        if (typeof content !== 'string' || !content.trim()) {
            await this.povKvalRepository.updateAiLoad(id, false);
            throw ApiErrors.BadRequest('Нейросеть не вернула текст');
        }

        let aiData;
        try {
            aiData = parseAiJson(content);
        } catch {
            await this.povKvalRepository.updateAiLoad(id, false);
            throw ApiErrors.BadRequest('Нейросеть вернула не JSON');
        }

        bindCategory(aiData, KVAL_CATEGORIES);
        const updated = await this.povKvalRepository.updateAiData(id, aiData);
        if (!updated) {
            throw ApiErrors.NotFound('Пост не найден');
        }

        return updated;
    }

    async deepseekRequestAttestaciya(id, data) {
        let completion;
        try {
            completion = await this.openai.chat.completions.create({
                messages: [
                    {
                        role: "system",
                        content: `Ты редактор текстов страниц аттестации. На входе один JSON страницы. Верни только валидный JSON, без markdown и без пояснений.

                Каждое поле верхнего уровня имеет вид { value, weight, description }.
                weight и description не меняй ни у одного поля. Ключи не добавляй и не удаляй, кроме обязательных новых полей what_waiting_for, for_who и category. null и пустые массивы оставь как есть.

                Ключевые слова бери только из исходного текста: название программы, «обучение», «курсы», «аттестация», документы (удостоверение, свидетельство), формат (дистанционно, очно, практика), цену. Город в ключевые слова не включай и в переписанном тексте не оставляй (кроме таблиц в seo_text — см. правило по городам). Новые ключевые темы не придумывай. Эти слова в переписанном тексте оставь. Название программы склоняй правильно. Категорию бери только из списка аттестации ниже.

                Перепиши заново каждое предложение в полях ниже. Формулировку меняй целиком. Замена одного слова («Обучение» на «Курсы») — это не переписывание, такой ответ не принимается. Дословное предложение из источника — ошибка. Ответ, где изменены только первые абзацы, а хвост скопирован, — ошибка.
                - title.value — весь текст
                - seo.value.title — весь текст
                - seo.value.og_title — весь текст
                - seo.value.og_description — весь текст, он не должен совпасть с источником
                - seo.value.meta_description — весь текст, он не должен совпасть с источником
                - faq.value[].question — каждый вопрос, с первого элемента массива до последнего
                - faq.value[].answer — каждый ответ, каждое предложение, с первого элемента массива до последнего
                - seo_text.value — каждое предложение внутри HTML, включая последние абзацы и пункты списков
                - footer_text.value — каждое предложение внутри HTML, включая последние абзацы и цитату

                В seo_text.value и footer_text.value теги оставь те же: те же h2, h3, p, ul, ol, li, blockquote, то же число пунктов. Атрибуты тегов не добавляй. Меняется только текст между тегами, и меняется он весь.

                Число вопросов в faq.value не меняй, порядок не меняй.

                Факты не добавляй и не выбрасывай: документы, законы, номера статей, даты, сроки, часы, цены, название учебного центра, числа. Город из переписываемых полей убери (кроме сравнительных таблиц в seo_text). Слова не коверкай и не подменяй кириллицу латиницей.

                Поля ниже вставь символ в символ, без правок и без опечаток:
                - skip
                - sourceUrl.value
                - seo.value.slug, seo.value.og_url, seo.value.og_type, seo.value.og_image
                - price целиком
                - training целиком
                - tariffs целиком
                - popular, recommended, recommend, price_variants целиком
${EXTRA_AI_FIELDS_PROMPT}
${ATTEST_CATEGORY_PROMPT}`
                    },
                    {
                        role: "user",
                        content: `${JSON.stringify(data)}

Перед ответом проверь: переписаны все элементы faq.value от первого до последнего, весь текст seo_text.value и footer_text.value, title.value, seo.value.title, og_title, og_description и meta_description. Совпадение предложения с источником — ошибка. Запрещённые поля вставлены без изменений. Поле what_waiting_for есть, в нём ровно 5 карточек. Поле for_who есть, в нём от 6 до 10 коротких title. В переписанных полях нет конкретного города (кроме сравнительных таблиц в seo_text). Везде вместо НЦПО стоит УЦЦР. Поле category есть: value — одна категория из переданного списка (id_cat, name, slug без изменений) либо null, если специализация ни к одной категории не подходит.`
                    }
                ],
                model: "deepseek-flash",
                thinking: { type: "enabled" },
                reasoning_effort: "high",
                stream: false,
                temperature: 0.8,
            });
        } catch (error) {
            const message = error?.error?.message || error?.message || 'Нейросеть вернула ошибку';
            console.error(`[ai] DeepSeek attestaciya пост ${id}:`, message);
            await this.attestaciyaRepository.updateAiLoad(id, false);
            throw ApiErrors.BadRequest(message);
        }

        const content = completion?.choices?.[0]?.message?.content;
        console.log(`[ai] DeepSeek ответил, attestaciya пост ${id}`);
        if (typeof content !== 'string' || !content.trim()) {
            await this.attestaciyaRepository.updateAiLoad(id, false);
            throw ApiErrors.BadRequest('Нейросеть не вернула текст');
        }

        let aiData;
        try {
            aiData = parseAiJson(content);
        } catch {
            await this.attestaciyaRepository.updateAiLoad(id, false);
            throw ApiErrors.BadRequest('Нейросеть вернула не JSON');
        }

        bindCategory(aiData, ATTEST_CATEGORIES);
        const updated = await this.attestaciyaRepository.updateAiData(id, aiData);
        if (!updated) {
            throw ApiErrors.NotFound('Пост не найден');
        }

        return updated;
    }
}

export default AiService;


