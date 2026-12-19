import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';

import {
  account,
  accountsApi,
  eur,
  group,
  liability,
  liabilityCategory,
  product,
  productCategory,
} from '@/test/accounts-api';
import { signedIn } from '@/test/api';
import { renderApp } from '@/test/render-app';
import { server } from '@/test/server';

const banks = group(1, 'Banks');
const loans = group(2, 'Loans');
const current = account({ id: 11, name: 'Current account', bank_account_group_id: banks.id });
const mortgageAccount = account({
  id: 21,
  name: 'Mortgage',
  bank_account_group_id: loans.id,
  kind: 'loan',
});
const tvAccount = account({
  id: 22,
  name: 'TV on instalments',
  bank_account_group_id: loans.id,
  kind: 'loan',
});
const carAccount = account({
  id: 23,
  name: 'Car loan',
  bank_account_group_id: loans.id,
  kind: 'loan',
  currency_id: eur.id,
});
const oldLoan = account({
  id: 24,
  name: 'Old loan',
  bank_account_group_id: loans.id,
  kind: 'loan',
  is_visible: false,
});

const homeLoans = liabilityCategory(51, 'Mortgage');
const hirePurchase = liabilityCategory(52, 'Hire purchase');
const electronics = productCategory(61, 'Electronics');
const tv = product({ id: 71, name: 'TV', product_category_id: electronics.id });
const phone = product({ id: 72, name: 'Phone', product_category_id: electronics.id });

const mortgage = liability({
  id: 81,
  bank_account_id: mortgageAccount.id,
  liability_category_id: homeLoans.id,
  principal_amount: '300000.00',
  start_date: '2024-03-15T00:00:00Z',
  installment_count: 360,
  installment_amount: '1250.00',
  total_borrowed: '300000.00',
  total_repaid: '45000.00',
  note: 'Fixed rate until 2029',
});
const tvPurchase = liability({
  id: 82,
  bank_account_id: tvAccount.id,
  liability_category_id: hirePurchase.id,
  product_id: tv.id,
  principal_amount: '2400.00',
  start_date: '2025-01-10T00:00:00Z',
  installment_count: 10,
  total_borrowed: '2400.00',
  total_repaid: '2400.00',
});

function someLiabilities() {
  return accountsApi({
    groups: [banks, loans],
    accounts: [current, mortgageAccount, tvAccount, carAccount, oldLoan],
    liabilityCategories: [homeLoans, hirePurchase],
    productCategories: [electronics],
    products: [tv, phone],
    liabilities: [tvPurchase, mortgage],
  });
}

function start(path: string, api: ReturnType<typeof accountsApi>) {
  server.use(signedIn, ...api.handlers);
  return renderApp(path);
}

/** The text of an element with plain spaces (Intl puts no-break ones). */
function text(element: HTMLElement): string {
  return element.textContent.replace(/\s/g, ' ');
}

async function closed(dialog: HTMLElement): Promise<void> {
  await waitFor(() => {
    expect(dialog).not.toBeInTheDocument();
  });
}

describe('the list of liabilities', () => {
  test('the main navigation leads to the liabilities, those being repaid first', async () => {
    const { user } = start('/', someLiabilities());

    await user.click(await screen.findByRole('link', { name: 'Liabilities' }));

    const open = await screen.findByRole('list', { name: 'Being repaid' });
    expect(screen.getByRole('heading', { level: 1, name: 'Liabilities' })).toBeInTheDocument();
    const item = within(open).getByRole('listitem', { name: 'Mortgage' });
    expect(text(item)).toBe(
      [
        'Mortgage',
        'Mortgage · Started Mar 15, 2024 · Agreed PLN 300,000.00 · 360 instalments of PLN 1,250.00',
        'Fixed rate until 2029',
        'OwedPLN 255,000.00',
        'PLN 45,000.00 of PLN 300,000.00 repaid (15%)',
      ].join(''),
    );
    const meter = within(item).getByRole('meter', { name: 'Repaid' });
    expect(meter).toHaveAttribute('aria-valuenow', '15');
    expect(meter.getAttribute('aria-valuetext')?.replace(/\s/g, ' ')).toBe(
      'PLN 45,000.00 of PLN 300,000.00 repaid',
    );
    expect(within(item).getByRole('link', { name: 'Mortgage' })).toHaveAttribute(
      'href',
      '/accounts/21',
    );

    const repaid = screen.getByRole('list', { name: 'Repaid' });
    expect(text(within(repaid).getByRole('listitem', { name: 'TV on instalments' }))).toContain(
      'Hire purchase · TV, pcs · Started Jan 10, 2025 · Agreed PLN 2,400.00 · 10 instalments',
    );
  });

  test('a liability needs a loan account', async () => {
    start('/liabilities', accountsApi({ groups: [banks], accounts: [current] }));

    expect(
      await screen.findByRole('heading', { name: 'No loan accounts yet' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Add a loan account' })).toHaveAttribute(
      'href',
      '/accounts',
    );
    expect(screen.queryByRole('button', { name: 'New liability' })).not.toBeInTheDocument();
  });

  test('a loan account is enough to start', async () => {
    start(
      '/liabilities',
      accountsApi({ groups: [banks, loans], accounts: [current, mortgageAccount] }),
    );

    expect(await screen.findByRole('heading', { name: 'No liabilities yet' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New liability' })).toBeInTheDocument();
  });

  test('with every loan account taken, there is no new liability to add', async () => {
    start(
      '/liabilities',
      accountsApi({
        groups: [banks, loans],
        accounts: [current, mortgageAccount],
        liabilityCategories: [homeLoans],
        liabilities: [mortgage],
      }),
    );

    expect(await screen.findByRole('list', { name: 'Being repaid' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'New liability' })).not.toBeInTheDocument();
  });

  test('deleting a liability leaves its account', async () => {
    const api = someLiabilities();
    const { user } = start('/liabilities', api);

    await user.click(await screen.findByRole('button', { name: 'Delete Mortgage' }));
    const confirm = await screen.findByRole('alertdialog', {
      name: 'Delete the liability of Mortgage?',
    });
    await user.click(within(confirm).getByRole('button', { name: 'Delete' }));

    await waitFor(() => {
      expect(screen.queryByRole('list', { name: 'Being repaid' })).not.toBeInTheDocument();
    });
    expect(api.changes).toEqual([
      { method: 'DELETE', path: '/api/liabilities/81', body: undefined },
    ]);
    expect(api.data.accounts).toContainEqual(mortgageAccount);
  });
});

describe('adding and editing a liability', () => {
  test('a new liability on a free loan account, in its currency, with a new category', async () => {
    const api = someLiabilities();
    const { user } = start('/liabilities', api);

    await user.click(await screen.findByRole('button', { name: 'New liability' }));
    const dialog = await screen.findByRole('dialog', { name: 'New liability' });
    // Only loan accounts that track no liability yet, and are not hidden.
    const accountField = within(dialog).getByLabelText('Loan account');
    expect(
      within(accountField)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Car loan']);
    expect(within(dialog).getByLabelText('Amount borrowed in EUR')).toBeInTheDocument();

    await user.selectOptions(within(dialog).getByLabelText('Category'), 'New category…');
    await user.type(within(dialog).getByLabelText('New category'), 'Car loan');
    await user.type(within(dialog).getByLabelText('Amount borrowed in EUR'), '12 000,5');
    await user.clear(within(dialog).getByLabelText('Start date'));
    await user.type(within(dialog).getByLabelText('Start date'), '2026-11-02');
    await user.type(within(dialog).getByLabelText('Instalments'), '48');
    await user.type(within(dialog).getByLabelText('Instalment in EUR'), '260');
    await user.type(within(dialog).getByLabelText('Note'), 'From the dealer');
    await user.click(within(dialog).getByRole('button', { name: 'Add liability' }));

    await closed(dialog);
    expect(api.changes).toEqual([
      { method: 'POST', path: '/api/liability-categories', body: { name: 'Car loan' } },
      {
        method: 'POST',
        path: '/api/liabilities',
        body: {
          bank_account_id: carAccount.id,
          liability_category_id: 100,
          product_id: null,
          principal_amount: '12000.50',
          start_date: '2026-11-02T00:00:00Z',
          installment_count: 48,
          installment_amount: '260.00',
          note: 'From the dealer',
        },
      },
    ]);
    const item = await screen.findByRole('listitem', { name: 'Car loan' });
    expect(text(item)).toContain('Car loan · Started Nov 2, 2026 · Agreed €12,000.50');
    expect(text(item)).toContain('Nothing borrowed yet: record the payout, or the purchase');
    // Every loan account now tracks a liability.
    expect(screen.queryByRole('button', { name: 'New liability' })).not.toBeInTheDocument();
  });

  test('the form says what is missing or wrong before anything is sent', async () => {
    const api = someLiabilities();
    const { user } = start('/liabilities', api);

    await user.click(await screen.findByRole('button', { name: 'New liability' }));
    const dialog = await screen.findByRole('dialog', { name: 'New liability' });
    await user.type(within(dialog).getByLabelText('Instalments'), '1.5');
    await user.type(within(dialog).getByLabelText('Instalment in EUR'), 'abc');
    // Typed, but none of the products chosen.
    await user.type(within(dialog).getByRole('combobox', { name: 'Product' }), 'Lawnmower');
    await user.click(within(dialog).getByRole('button', { name: 'Add liability' }));

    expect(await within(dialog).findByText('Required')).toBeInTheDocument();
    expect(within(dialog).getByText('Enter a whole number')).toBeInTheDocument();
    expect(within(dialog).getByText('Enter an amount such as 1234.50')).toBeInTheDocument();
    expect(
      within(dialog).getByText('Choose one of your products, or leave this empty'),
    ).toBeInTheDocument();
    expect(api.changes).toEqual([]);
  });

  test('editing changes the terms, and a product can be chosen or taken off', async () => {
    const api = someLiabilities();
    const { user } = start('/liabilities', api);

    await user.click(await screen.findByRole('button', { name: 'Edit Mortgage' }));
    let dialog = await screen.findByRole('dialog', { name: 'Edit liability' });
    // Its own account is offered along with the free one.
    expect(within(dialog).getByLabelText('Loan account')).toHaveDisplayValue('Mortgage');
    expect(within(dialog).getByLabelText('Category')).toHaveDisplayValue('Mortgage');
    expect(within(dialog).getByLabelText('Amount borrowed in PLN')).toHaveValue('300000.00');
    expect(within(dialog).getByLabelText('Start date')).toHaveValue('2024-03-15');
    await user.clear(within(dialog).getByLabelText('Instalments'));
    await user.clear(within(dialog).getByLabelText('Instalment in PLN'));
    await user.type(within(dialog).getByRole('combobox', { name: 'Product' }), 'pho');
    await user.click(await screen.findByRole('option', { name: 'Phone, pcs' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    await closed(dialog);
    expect(api.changes).toEqual([
      {
        method: 'PATCH',
        path: '/api/liabilities/81',
        body: {
          bank_account_id: mortgageAccount.id,
          liability_category_id: homeLoans.id,
          product_id: phone.id,
          principal_amount: '300000.00',
          // The same day: the time it had stays.
          start_date: '2024-03-15T00:00:00Z',
          installment_count: null,
          installment_amount: null,
          note: 'Fixed rate until 2029',
        },
      },
    ]);
    expect(text(await screen.findByRole('listitem', { name: 'Mortgage' }))).toContain(
      'Mortgage · Phone, pcs · Started Mar 15, 2024 · Agreed PLN 300,000.00Fixed',
    );

    await user.click(screen.getByRole('button', { name: 'Edit TV on instalments' }));
    dialog = await screen.findByRole('dialog', { name: 'Edit liability' });
    const productField = within(dialog).getByRole('combobox', { name: 'Product' });
    expect(productField).toHaveValue('TV, pcs');
    await user.clear(productField);
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    await closed(dialog);
    expect(api.changes[1]?.body).toMatchObject({ product_id: null, installment_count: 10 });
  });

  test('what the API refuses is shown in the form', async () => {
    const api = someLiabilities();
    const { user } = start('/liabilities', api);

    await user.click(await screen.findByRole('button', { name: 'Edit Mortgage' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit liability' });
    // Meanwhile, elsewhere, another liability took the account.
    api.data.liabilities.push(
      liability({
        id: 84,
        bank_account_id: mortgageAccount.id,
        liability_category_id: homeLoans.id,
        principal_amount: '1.00',
      }),
    );
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'This loan account already belongs to another liability',
    );
  });
});
