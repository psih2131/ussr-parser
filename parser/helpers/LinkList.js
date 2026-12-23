/**
 * Сбор списков ссылок из локальных sitemap / других источников.
 * Каждый метод — свой набор ссылок.
 */

import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { log } from '../utils.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../data');

const OBUCHENIE_PREFIX = 'https://ncpo.ru/rabochie-spetsialnosti';
const PROF_PERE_PREFIX = 'https://ncpo.ru/profperepodgotovka';
const POV_KVAL_PREFIX = 'https://ncpo.ru/povyshenie-kvalifikatsii';
const ATTESTACIYA_PREFIX = 'https://ncpo.ru/attestaciya';

export class LinkList {
  // Рабочие специальности: sitemap.xml → ссылки с /rabochie-spetsialnosti
  async getObuchenieLinks() {
    const sitemapPath = path.join(DATA_DIR, 'sitemap.xml');
    log('LinkList: читаем', sitemapPath);

    const xml = await fs.readFile(sitemapPath, 'utf8');
    const urls = [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/gi)].map((m) => m[1].trim());
    const links = [...new Set(urls.filter((url) => url.includes(OBUCHENIE_PREFIX)))];

    log(`LinkList: найдено ${links.length} ссылок /rabochie-spetsialnosti`);
    return links;
  }

  // Профпереподготовка: sitemap-profperepodgotovka.xml → ссылки с /profperepodgotovka
  async getProfPerepodgotovkaLinks() {
    const sitemapPath = path.join(DATA_DIR, 'sitemap-profperepodgotovka.xml');
    log('LinkList: читаем', sitemapPath);

    const xml = await fs.readFile(sitemapPath, 'utf8');
    const urls = [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/gi)].map((m) => m[1].trim());
    const links = [...new Set(urls.filter((url) => url.includes(PROF_PERE_PREFIX)))];

    log(`LinkList: найдено ${links.length} ссылок /profperepodgotovka`);
    return links;
  }

  // Повышение квалификации: sitemap-povyshenie-kvalifikatsii.xml → /povyshenie-kvalifikatsii
  async getPovyshenieKvalifikatsiiLinks() {
    const sitemapPath = path.join(DATA_DIR, 'sitemap-povyshenie-kvalifikatsii.xml');
    log('LinkList: читаем', sitemapPath);

    const xml = await fs.readFile(sitemapPath, 'utf8');
    const urls = [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/gi)].map((m) => m[1].trim());
    const links = [...new Set(urls.filter((url) => url.includes(POV_KVAL_PREFIX)))];

    log(`LinkList: найдено ${links.length} ссылок /povyshenie-kvalifikatsii`);
    return links;
  }

  // Аттестация: sitemap-attestaciya.xml → ссылки с /attestaciya
  async getAttestaciyaLinks() {
    const sitemapPath = path.join(DATA_DIR, 'sitemap-attestaciya.xml');
    log('LinkList: читаем', sitemapPath);

    const xml = await fs.readFile(sitemapPath, 'utf8');
    const urls = [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/gi)].map((m) => m[1].trim());
    const links = [...new Set(urls.filter((url) => url.includes(ATTESTACIYA_PREFIX)))];

    log(`LinkList: найдено ${links.length} ссылок /attestaciya`);
    return links;
  }

  // Охрана труда — источник ссылок добавим позже
  async getOhranaTrudaLinks() {
    throw new Error('LinkList.getOhranaTrudaLinks: источник ссылок ещё не задан');
  }
}
