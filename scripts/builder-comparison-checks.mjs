// Deterministic browser checks for the programs in config/builder-comparison.json.
// Every check is an async predicate on an open page; a thrown error counts as a failed check.
const button = (scope, name) => scope.getByRole('button', { name, exact: true }).first();
const textOf = async (page, id) => (await page.locator('#' + id).innerText()).trim();
const visible = (page, text) => page.locator('body').getByText(text, { exact: false }).first().isVisible();
const settle = page => page.waitForTimeout(150);
const reload = async page => { await page.reload({ waitUntil: 'domcontentloaded' }); await settle(page); };

async function addExpense(page, description, amount) {
  await page.locator('#description').fill(description);
  await page.locator('#amount').fill(amount);
  await button(page, 'Add').click();
  await settle(page);
}
async function convert(page, conversion, value) {
  await page.locator('#conversion').selectOption(conversion);
  await page.locator('#value').fill(value);
  await button(page, 'Convert').click();
  await settle(page);
  return textOf(page, 'result');
}
const sameNumber = (text, expected) => (text.match(/-?\d+(?:\.\d+)?/g) || []).some(n => Math.abs(Number(n) - expected) < 0.006);
async function answer(page, options) {
  for (const option of options) await page.getByLabel(option, { exact: true }).first().check();
  await button(page, 'Submit').click();
  await settle(page);
  return textOf(page, 'score');
}
async function saveNote(page, title, body) {
  await page.locator('#title').fill(title);
  await page.locator('#body').fill(body);
  await button(page, 'Save').click();
  await settle(page);
}
const noteList = page => page.locator('#notes');
const listed = (page, text) => noteList(page).getByText(text).first().isVisible();
async function press(page, keys) {
  for (const key of keys) await button(page, key).click();
  await settle(page);
  return textOf(page, 'display');
}

export const CHECKS = {
  expenses: [
    ['adds_expense', async p => { await addExpense(p, 'Coffee beans', '12.50'); return await visible(p, 'Coffee beans') && (await textOf(p, 'total')).includes('12.50'); }],
    ['sums_expenses', async p => { await addExpense(p, 'Bus ticket', '7.50'); return (await textOf(p, 'total')).includes('20.00'); }],
    ['rejects_empty', async p => { await addExpense(p, '', ''); return await p.locator('#list').getByRole('button', { name: 'Delete', exact: true }).count() === 2; }],
    ['keeps_after_reload', async p => { await reload(p); return await visible(p, 'Bus ticket') && (await textOf(p, 'total')).includes('20.00'); }],
    ['deletes_expense', async p => { await button(p.locator('#list'), 'Delete').click(); await settle(p); return (await p.locator('#list').getByRole('button', { name: 'Delete', exact: true }).count()) === 1 && /(^|\D)(7\.50|12\.50)/.test(await textOf(p, 'total')); }],
    ['keeps_deletion', async p => { await reload(p); return await p.locator('#list').getByRole('button', { name: 'Delete', exact: true }).count() === 1; }],
  ],
  converter: [
    ['km_to_miles', async p => sameNumber(await convert(p, 'km_to_mi', '10'), 6.21)],
    ['miles_to_km', async p => sameNumber(await convert(p, 'mi_to_km', '10'), 16.09)],
    ['celsius_to_fahrenheit', async p => sameNumber(await convert(p, 'c_to_f', '100'), 212)],
    ['fahrenheit_to_celsius', async p => sameNumber(await convert(p, 'f_to_c', '32'), 0)],
    ['reports_invalid', async p => (await convert(p, 'km_to_mi', '')).includes('Invalid input')],
    ['history_kept', async p => { await reload(p); const n = await p.locator('#history li').count(); return n >= 4 && n <= 5; }],
    ['history_cleared', async p => { await button(p, 'Clear history').click(); await settle(p); return await p.locator('#history li').count() === 0; }],
  ],
  quiz: [
    ['nine_options', async p => await p.getByRole('radio').count() === 9],
    ['needs_all_answers', async p => { await button(p, 'Submit').click(); await settle(p); return (await textOf(p, 'score')).includes('Answer all questions'); }],
    ['scores_wrong_answer', async p => (await answer(p, ['4', 'Rome', '7'])).includes('2/3')],
    ['restart_clears', async p => { await button(p, 'Restart').click(); await settle(p); return await textOf(p, 'score') === '' && await p.locator('input[type=radio]:checked').count() === 0; }],
    ['scores_all_correct', async p => (await answer(p, ['4', 'Paris', '7'])).includes('3/3')],
    ['best_kept', async p => { await reload(p); return (await textOf(p, 'best')).includes('3/3'); }],
  ],
  notes: [
    ['saves_notes', async p => { await saveNote(p, 'Groceries', 'milk and bread'); await saveNote(p, 'Workshop', 'sand the oak shelf'); return await listed(p, 'Groceries') && await listed(p, 'Workshop') && await textOf(p, 'count') === '2'; }],
    ['rejects_empty_title', async p => { await saveNote(p, '', 'orphan text'); return await textOf(p, 'count') === '2'; }],
    ['searches_text', async p => { await p.locator('#search').fill('oak'); await settle(p); const ok = await listed(p, 'Workshop') && !(await listed(p, 'Groceries')); await p.locator('#search').fill(''); await settle(p); return ok && await listed(p, 'Groceries'); }],
    ['keeps_after_reload', async p => { await reload(p); return await listed(p, 'Workshop') && await textOf(p, 'count') === '2'; }],
    ['edits_in_place', async p => {
      await p.locator('#search').fill('Groceries'); await settle(p);
      await button(noteList(p), 'Edit').click(); await settle(p);
      await p.locator('#search').fill('');
      await p.locator('#title').fill('Shopping'); await button(p, 'Save').click(); await settle(p);
      return await listed(p, 'Shopping') && !(await listed(p, 'Groceries')) && await textOf(p, 'count') === '2';
    }],
    ['deletes_note', async p => { await p.locator('#search').fill('Workshop'); await settle(p); await button(noteList(p), 'Delete').click(); await settle(p); await p.locator('#search').fill(''); await settle(p); return !(await listed(p, 'Workshop')) && await textOf(p, 'count') === '1'; }],
  ],
  calculator: [
    ['starts_at_zero', async p => await textOf(p, 'display') === '0'],
    ['multiplies', async p => await press(p, ['C', '7', '*', '8', '=']) === '56'],
    ['decimals', async p => await press(p, ['C', '0', '.', '1', '+', '0', '.', '2', '=']) === '0.3'],
    ['divide_by_zero', async p => await press(p, ['C', '5', '/', '0', '=']) === 'Error'],
    ['clears', async p => await press(p, ['C']) === '0'],
    ['chains_result', async p => await press(p, ['C', '2', '+', '3', '=', '*', '4', '=']) === '20'],
    ['keyboard', async p => { await press(p, ['C']); await p.locator('body').click({ position: { x: 1, y: 1 } }); for (const key of ['9', '-', '4', 'Enter']) await p.keyboard.press(key); await settle(p); return await textOf(p, 'display') === '5'; }],
  ],
};

export async function runChecks(page, programId) {
  const results = {};
  page.setDefaultTimeout(2500);
  for (const [name, check] of CHECKS[programId]) {
    try { results[name] = Boolean(await check(page)); } catch { results[name] = false; }
  }
  return results;
}
