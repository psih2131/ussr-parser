/**
 * Парсинг раздела «Профессиональная переподготовка».
 * Список ссылок приходит снаружи (LinkList → Parser).
 */

import {
  goTo,
  randomBetween,
  sleep,
  sleepBetweenBatches,
  sleepBetweenPages,
} from '../browser.js';

import { log } from '../utils.js';
import { TrainingProps } from '../dom/trainingProps.js';

import ProfPereRepository from '../../repositories/parser/prof_pere.js';

const EMPTY_PAGE_DELAY_MS = 1 * 60 * 1000;
const RETRY_DELAY_MS = 30 * 1000;

const field = (value, weight, description) => ({ value, weight, description });

// хоть одно поле пустое — считаем страницу битой
function isEmptyPage(data) {
  const seo = data.seo?.value;
  return (
    data.title?.value == null ||
    seo?.title == null ||
    seo?.meta_description == null ||
    seo?.slug == null
  );
}

async function scrapePage(page, url) {
  await goTo(page, url);

  const fields = await page.evaluate(() => {
    // каталог / сайдбар-раздел — не карточка профессии
    if (document.querySelector('.a111.sidebar, .a111 .sidebar')) {
      return { skip: true, sourceUrl: location.href };
    }

    const meta = (sel) => document.querySelector(sel)?.content?.trim() || null;

    return {
      title: document.querySelector('.banners-big__title h1')?.innerText?.trim() || null,
      seo: {
        title: document.title?.trim() || null,
        meta_description: meta('meta[name="description"]') || null,
        slug:
          location.pathname.replace(/\/+$/, '').split('/').filter(Boolean).pop() || null,
        og_title: meta('meta[property="og:title"]') || null,
        og_type: meta('meta[property="og:type"]') || null,
        og_image: meta('meta[property="og:image"]') || null,
        og_url: meta('meta[property="og:url"]') || null,
        og_description: meta('meta[property="og:description"]') || null,
      },
      price: {
        current_price: document.querySelector('.price__new_div .price__new-val')?.getAttribute('content')?.trim() || null,
        old_price: document.querySelector('.price__old_div .price__old .price__old-val')?.innerText?.trim() || null,
      },
      faq: [...document.querySelectorAll('.detail-block.faq .item-accordion-wrapper')]
        .map((el) => ({
          question: el.querySelector('.accordion-head')?.innerText?.replace(/\s+/g, ' ').trim() || null,
          answer: el.querySelector('.accordion-body')?.innerText?.replace(/\s+/g, ' ').trim() || null,
        }))
        .filter((item) => item.question),
      sourceUrl: location.href,
    };
  });

  if (fields?.skip) {
    log(fields);
    return fields;
  }

  const data = {
    title: field(fields.title, 1, 'Заголовок страницы'),
    sourceUrl: field(fields.sourceUrl, 2, 'Адрес спарсенной страницы'),
    seo: field(fields.seo, 3, 'SEO из head: title, description, slug и Open Graph'),
    price: field(fields.price, 4, 'Текущая и старая цена'),
    training: field(
      {
        qualification: await TrainingProps.qualification(page),
        rank: await TrainingProps.rank(page),
        duration: await TrainingProps.duration(page),
      },
      5,
      'Квалификация, разряд и срок обучения',
    ),
    faq: field(fields.faq, 6, 'Вопросы и ответы'),
    price_variants: field(await TrainingProps.priceVariants(page), 7, 'Варианты стоимости курса'),
    tariffs: field(await TrainingProps.tariffs(page), 8, 'Тарифы: стикер, название, текст и цены'),
    popular: field(await TrainingProps.popular(page), 9, 'Популярные специальности'),
    recommended: field(await TrainingProps.recommended(page), 10, 'Блок «Интересуются также»'),
    recommend: field(await TrainingProps.recommend(page), 11, 'Блок «Рекомендуем»'),
    seo_text: field(await TrainingProps.seoText(page), 12, 'Текстовый SEO-блок, HTML сохранён'),
    footer_text: field(await TrainingProps.footerText(page), 13, 'Нижний текстовый блок, HTML сохранён'),
    skip: field(false, 14, 'Служебный флаг пропуска страницы'),
  };

  log(data);
  return data;
}

function errorText(error) {
  const message = error?.message || String(error);
  return message.slice(0, 500);
}

// после обрыва соединения страница часто уже непригодна — открываем новую
async function replacePage(browser, page) {
  try {
    await page.close();
  } catch {
    // цель уже закрыта
  }
  return browser.newPage();
}

// сеть отказала — один повтор через 30 сек, иначе ошибка наверх не летит
async function scrapeWithRetry(browser, page, url) {
  try {
    return { page, data: await scrapePage(page, url) };
  } catch (error) {
    log('ошибка открытия, повтор через 30 сек:', url, errorText(error));
    await sleep(RETRY_DELAY_MS);

    const nextPage = await replacePage(browser, page);
    try {
      return { page: nextPage, data: await scrapePage(nextPage, url) };
    } catch (retryError) {
      log('повтор не помог:', url, errorText(retryError));
      return { page: nextPage, error: retryError };
    }
  }
}

// пишем ошибку в parser_logs; уже собранный пост не затираем
async function saveConnectionError(profPere, url, error) {
  const parser_logs = `нет соединения: ${errorText(error)}`;
  const existing = await profPere.getByUrl(url);

  if (existing?.parser_load) {
    log('уже собрано, данные не затираем', existing.id, url);
    return;
  }

  const payload = {
    title: existing?.title ?? null,
    parser_load: false,
    post_data: existing?.post_data ?? {},
    parser_logs,
  };

  if (existing) {
    await profPere.updateById(existing.id, payload);
    log('ошибка соединения записана', existing.id);
    return;
  }

  const created = await profPere.create({ url, ...payload });
  log('ошибка соединения записана', created.id);
}

export async function parseProfPerepodgotovka(browser, links = [], { skipExisting = false } = {}) {
  if (!links.length) {
    log('profperepodgotovka: список ссылок пуст');
    return;
  }

  let page = await browser.newPage();
  const profPere = new ProfPereRepository();
  log(`profperepodgotovka: карточек ${links.length}`);

  let nextBreakAt = randomBetween(50, 100);

  try {

    let count = 0;

    // if(links.length > 10){
    //   count = 10;
    // }
    // else{
    //   count = links.length;
    // }
    count = links.length;

    // с конца списка (последние ссылки sitemap первыми)
    for (let i = 0; i < count; i++) {
      const url = links[links.length - 1 - i];

      // режим «только недостающие»: уже сохранённый url не открываем
      if (skipExisting && await profPere.existsByUrl(url)) {
        log('уже в базе, пропуск:', url);
        continue;
      }

      let opened = await scrapeWithRetry(browser, page, url);
      page = opened.page;

      // сайт отклонил соединение — пишем лог и идём к следующей ссылке
      if (opened.error) {
        await saveConnectionError(profPere, url, opened.error);
        if (i < links.length - 1 && i != 0) {
          log('нет соединения, пауза 5 мин перед следующей ссылкой');
          await sleep(EMPTY_PAGE_DELAY_MS);
        }
        continue;
      }

      let data = opened.data;

      // .a111 .sidebar — не карточка, в БД не пишем
      // skip у карточки — объект { value: false }, его нельзя считать пропуском
      if (data?.skip === true || data?.skip?.value === true) {
        log('пропуск (sidebar):', data.sourceUrl?.value || data.sourceUrl || url);
        const pagePause = await sleepBetweenPages();
        log(`пауза ${pagePause} мс (${i + 1}/${links.length})`);
        continue;
      }

      // пусто — одна повторная попытка через 30 сек, иначе пропускаем
      if (isEmptyPage(data)) {
        log('пустые данные, повтор через 30 сек');
        await sleep(RETRY_DELAY_MS);
        opened = await scrapeWithRetry(browser, page, url);
        page = opened.page;

        if (opened.error) {
          await saveConnectionError(profPere, url, opened.error);
          if (i < links.length - 1 && i != 0) {
            log('нет соединения, пауза 5 мин перед следующей ссылкой');
            await sleep(EMPTY_PAGE_DELAY_MS);
          }
          continue;
        }

        data = opened.data;

        if (data?.skip === true || data?.skip?.value === true) {
          log('пропуск (sidebar):', data.sourceUrl?.value || data.sourceUrl || url);
          const pagePause = await sleepBetweenPages();
          log(`пауза ${pagePause} мс (${i + 1}/${links.length})`);
          continue;
        }

        if (isEmptyPage(data)) {
          log('повтор не помог, пропускаем');
        }
      }

      const empty = isEmptyPage(data);
      const postUrl = data.sourceUrl?.value || url;
      const existing = await profPere.getByUrl(postUrl);
      const payload = {
        title: data.title?.value ?? null,
        parser_load: !empty,
        post_data: data,
        parser_logs: empty ? 'пустые данные / капча / блок' : null,
      };

      if (existing) {
        await profPere.updateById(existing.id, payload);
        log('пост обновлён', existing.id);
      } else {
        const created = await profPere.create({ url: postUrl, ...payload });
        log('пост создан', created.id);
      }

      // пустая страница (капча/блок) — ждём 5 мин перед следующей ссылкой
      if (empty && i < links.length - 1 && i != 0) {
        log('пустые данные, пауза 5 мин перед следующей ссылкой');
        await sleep(EMPTY_PAGE_DELAY_MS);
      } else {
        const pagePause = await sleepBetweenPages();
        log(`пауза ${pagePause} мс (${i + 1}/${links.length})`);
      }

      if (i + 1 >= nextBreakAt && i < links.length - 1) {
        const batchPause = await sleepBetweenBatches();
        log(`батч-пауза ${Math.round(batchPause / 60000)} мин после ${i + 1} ссылок`);
        nextBreakAt = i + 1 + randomBetween(50, 100);
      }
    }
  } finally {
    await page.close();
  }
}
