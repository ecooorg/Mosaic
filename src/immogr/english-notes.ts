/**
 * Stored research notes include Russian phrases. The interface is English, so they are translated when shown;
 * the stored records are not changed. Longer phrases come first.
 */
const PHRASES: Array<[string, string]> = [
  ['Публичный контакт управляющей компании здания; управление указанным домом подтверждается документом, но мандат по конкретной квартире требует подтверждения', 'Public contact of the building manager; a document confirms management of this building, the mandate for the specific flat needs confirmation'],
  ['Публичный контакт управляющей компании, связанной с другой квартирой в том же здании; принадлежность к конкретной квартире не подтверждена', 'Public contact of a property manager linked to another flat in the same building; the link to this flat is not confirmed'],
  ['Предварительное совпадение по населённому пункту, номеру дома, индексу и сходству названия улицы; подтвердить вручную', 'Preliminary match by locality, house number, postcode and similar street name; confirm by hand'],
  ['Публичный контакт агентства, указанного поставщиком объявлений по этому адресу; посредник, не подтверждение собственности', 'Public contact of the agency a listing provider names for this address; an intermediary, not proof of ownership'],
  ['Публичный контакт агентства, указанного в карточке конкретной квартиры; посредник по аренде, не подтверждение собственности', 'Public contact of the agency named on the listing of this flat; a letting intermediary, not proof of ownership'],
  ['Публичный контакт найден в источнике; актуальность и связь с объектом требуют подтверждения', 'Public contact found in the source; whether it is current and belongs to this property needs confirmation'],
  ['Площадь явно указана в сохранённой публикации; проверить, что относится к этой квартире', 'The area is stated in the saved publication; check that it refers to this flat'],
  ['Адрес с номером дома извлечён из контекста карточки; проверить точное соответствие отдельной квартире', 'The address with house number was taken from the listing context; check that it matches this flat'],
  ['Координаты официального входа в здание, не координаты отдельной квартиры; проверить адресное совпадение', 'Coordinates of the official building entrance, not of the flat; check the address match'],
  ['период оплаты может быть неясен, обязательно проверить', 'the payment period may be unclear, please check'],
  ['период оплаты не указан', 'payment period not stated'],
  ['Публичный контакт агентства, указанного в карточке конкретной квартиры', 'Public contact of the agency named on the listing of this flat'],
  ['Публичный контакт агентства', 'Public contact of the agency'],
  ['Публичный контакт агентства, указанного', 'Public contact of the agency named'],
  ['управляющей компании, указанной в объявлении', 'property manager named in the listing'],
  ['не подтверждает собственность или статус арендодателя', 'does not prove ownership or landlord status'],
  ['посредник по аренде, не подтверждение собственности', 'a letting intermediary, not proof of ownership'],
  ['посредник, не подтверждение собственности', 'an intermediary, not proof of ownership'],
  ['в карточке конкретной квартиры', 'on the listing of this flat'],
  ['посредник, не собственник', 'intermediary, not the owner'],
  ['Официальный сайт объекта; прямой контакт хозяина', 'Official site of the property; direct contact of the host'],
  ['Характеристика здания из', 'Building characteristic from'],
  ['не считать характеристикой отдельной квартиры', 'do not treat it as a characteristic of the flat'],
  ['Официальная расшифровка кода', 'Official meaning of code'],
  ['из приложенной таблицы кодов; относится к зданию', 'from the attached code table; refers to the building'],
  ['В источнике найдено значение', 'Value found in the source'],
  ['Объект без названия — требует проверки', 'Untitled property — needs checking'],
  ['цена требует подтверждения', 'price needs confirmation'],
  ['не подтверждена', 'not confirmed'],
  ['требует подтверждения', 'needs confirmation'],
  ['требует подтверждение', 'needs confirmation'],
  ['бронирования', 'booking'],
  ['указана как контакт', 'is listed as contact'],
  ['указана как', 'is listed as'],
  ['в объявлении квартиры', 'in the flat listing'],
  ['комнатной квартиры', 'room flat'],
  ['по адресу', 'at'],
  ['агентство в', 'agency in'],
  ['для', 'for'],
  ['Координаты официального входа в здание', 'Coordinates of the official building entrance'],
  ['не координаты отдельной квартиры; проверить адресное совпадение', 'not the coordinates of the flat; check the address match'],
  ['объект без названия — требует проверки', 'untitled property — needs checking'],
  ['месяц', 'month'],
  ['неделю', 'week'],
];
const ORDERED = [...PHRASES].sort((a, b) => b[0].length - a[0].length);

export function toEnglishNotes(value: string): string {
  if (!/[\u0400-\u04FF]/.test(value)) return value;
  return ORDERED.reduce((text, [from, to]) => text.split(from).join(to), value);
}

// Price lines only: listing text such as titles and descriptions keeps the words of its source.
const PRICE_PHRASES: Array<[RegExp, string]> = ([
  ['\\(период оплаты не указан; цена требует подтверждения\\)', '(period unknown; requires confirmation)'],
  ['\\((?:цена требует подтверждения|не подтверждена; требует подтверждения)\\)', '(requires confirmation)'],
  ['месяц', 'month'],
  ['неделю', 'week'],
  ['Preis nicht öffentlich auf der geöffneten Seite angezeigt', 'Price not shown on the opened page'],
  ['Preis auf Anfrage', 'Price on request'],
  ['je nach Saison und Personenzahl', 'depending on season and number of guests'],
  ['Nebenkosten nicht eindeutig angegeben', 'ancillary costs not clearly stated'],
  ['verfügbar nach Vereinbarung', 'available by arrangement'],
  ['(?:sofort verfügbar|verfügbar sofort)', 'available immediately'],
  ['verfügbar ab', 'available from'],
  ['Mindestaufenthalt (\\d+) Nächte', 'minimum stay $1 nights'],
  ['Endreinigung inkl\\. Wäsche', 'final cleaning incl. linen'],
  ['Endreinigung', 'final cleaning'],
  ['exkl\\. Nebenkosten', 'excl. ancillary costs'],
  ['Nebenkosten', 'ancillary costs'],
  ['Wäsche', 'linen'],
  ['Monat', 'month'],
  ['Wochen', 'weeks'],
  ['Woche', 'week'],
  ['Nacht', 'night'],
  ['Personen', 'persons'],
  ['brutto', 'gross'],
  ['netto', 'net'],
  ['ca\\.', 'approx.'],
  ['ab(?= (?:CHF|\\d))', 'from'],
] as Array<[string, string]>).map(([from, to]) => [new RegExp(String.raw`(?<!\p{L})${from}(?!\p{L})`, 'gu'), to]);

export function toEnglishPrice(value: string): string {
  return PRICE_PHRASES.reduce((text, [from, to]) => text.replace(from, to), value);
}

/** Same translation applied to every string of a card or display model; the input object is not modified. */
export function toEnglishDeep<T>(value: T): T {
  if (typeof value === 'string') return toEnglishNotes(value) as T;
  if (Array.isArray(value)) return value.map(item => toEnglishDeep(item)) as T;
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, toEnglishDeep(item)])) as T;
  return value;
}
