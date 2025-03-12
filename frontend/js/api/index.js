/**
 * Main API Service
 * Combines all specialized API services
 */

import AuthApiService from './auth.js';
import ProductsApiService from './products.js';
import ShopsApiService from './shops.js';
import AccountsApiService from './accounts.js';
import CurrenciesApiService from './currencies.js';
import TransfersApiService from './transfers.js';
import IncomesApiService from './incomes.js';
// import ExpensesApiService from './expenses.js';
// import TagsApiService from './tags.js';

class ApiService {
    constructor() {
        // Create auth service first
        this.auth = new AuthApiService();

        // Share the token with other services
        const sharedToken = this.auth.token;

        // Create other services with the same token
        this.products = new ProductsApiService();
        this.shops = new ShopsApiService();
        this.accounts = new AccountsApiService();
        this.currencies = new CurrenciesApiService();
        this.transfers = new TransfersApiService();
        this.incomes = new IncomesApiService();
        // this.expenses = new ExpensesApiService();
        // this.tags = new TagsApiService();

        // Ensure all services use the same token
        this.products.token = sharedToken;
        this.shops.token = sharedToken;
        this.accounts.token = sharedToken;
        this.currencies.token = sharedToken;
        this.transfers.token = sharedToken;
        this.incomes.token = sharedToken;
        // this.expenses.token = sharedToken;
        // this.tags.token = sharedToken;

        // Override setToken to update token across all services
        const originalSetToken = this.auth.setToken.bind(this.auth);
        this.auth.setToken = (token) => {
            originalSetToken(token);
            this.products.token = token;
            this.shops.token = token;
            this.accounts.token = token;
            this.currencies.token = token;
            this.transfers.token = token;
            this.incomes.token = token;
            // this.expenses.token = token;
            // this.tags.token = token;

            if (this.auth.debug) {
                console.log('Token updated across all API services');
            }
        };

        // Override clearToken to clear token across all services
        const originalClearToken = this.auth.clearToken.bind(this.auth);
        this.auth.clearToken = () => {
            originalClearToken();
            this.products.token = null;
            this.shops.token = null;
            this.accounts.token = null;
            this.currencies.token = null;
            this.transfers.token = null;
            this.incomes.token = null;
            // this.expenses.token = null;
            // this.tags.token = null;

            if (this.auth.debug) {
                console.log('Token cleared across all API services');
            }
        };

        // Auth and user methods
        this.setToken = this.auth.setToken.bind(this.auth);
        this.clearToken = this.auth.clearToken.bind(this.auth);
        this.isAuthenticated = this.auth.isAuthenticated.bind(this.auth);
        this.login = this.auth.login.bind(this.auth);
        this.register = this.auth.register.bind(this.auth);
        this.getCurrentUser = this.auth.getCurrentUser.bind(this.auth);
        this.updateCurrentUser = this.auth.updateCurrentUser.bind(this.auth);
        this.setBaseCurrency = this.auth.setBaseCurrency.bind(this.auth);

        // Products methods
        this.getProductCategories = this.products.getProductCategories.bind(this.products);
        this.getProductCategory = this.products.getProductCategory.bind(this.products);
        this.createProductCategory = this.products.createProductCategory.bind(this.products);
        this.updateProductCategory = this.products.updateProductCategory.bind(this.products);
        this.deleteProductCategory = this.products.deleteProductCategory.bind(this.products);

        this.getProducts = this.products.getProducts.bind(this.products);
        this.getProduct = this.products.getProduct.bind(this.products);
        this.createProduct = this.products.createProduct.bind(this.products);
        this.updateProduct = this.products.updateProduct.bind(this.products);
        this.deleteProduct = this.products.deleteProduct.bind(this.products);

        // Shop methods
        this.getShops = this.shops.getShops.bind(this.shops);
        this.getShop = this.shops.getShop.bind(this.shops);
        this.createShop = this.shops.createShop.bind(this.shops);
        this.updateShop = this.shops.updateShop.bind(this.shops);
        this.deleteShop = this.shops.deleteShop.bind(this.shops);

        // Currencies methods
        this.getCurrencies = this.currencies.getCurrencies.bind(this.currencies);
        this.getCurrency = this.currencies.getCurrency.bind(this.currencies);
        this.createCurrency = this.currencies.createCurrency.bind(this.currencies);
        this.updateCurrency = this.currencies.updateCurrency.bind(this.currencies);
        this.deleteCurrency = this.currencies.deleteCurrency.bind(this.currencies);

        // Account groups methods
        this.getAccountGroups = this.accounts.getAccountGroups.bind(this.accounts);
        this.getAccountGroup = this.accounts.getAccountGroup.bind(this.accounts);
        this.createAccountGroup = this.accounts.createAccountGroup.bind(this.accounts);
        this.updateAccountGroup = this.accounts.updateAccountGroup.bind(this.accounts);
        this.deleteAccountGroup = this.accounts.deleteAccountGroup.bind(this.accounts);

        // Bank accounts methods
        this.getBankAccounts = this.accounts.getBankAccounts.bind(this.accounts);
        this.getBankAccount = this.accounts.getBankAccount.bind(this.accounts);
        this.createBankAccount = this.accounts.createBankAccount.bind(this.accounts);
        this.updateBankAccount = this.accounts.updateBankAccount.bind(this.accounts);
        this.deleteBankAccount = this.accounts.deleteBankAccount.bind(this.accounts);

        // Transfer methods
        this.getTransfers = this.transfers.getTransfers.bind(this.transfers);
        this.getTransfer = this.transfers.getTransfer.bind(this.transfers);
        this.createTransfer = this.transfers.createTransfer.bind(this.transfers);
        this.updateTransfer = this.transfers.updateTransfer.bind(this.transfers);
        this.deleteTransfer = this.transfers.deleteTransfer.bind(this.transfers);

        this.getTransferTags = this.transfers.getTransferTags.bind(this.transfers);
        this.addTransferTag = this.transfers.addTransferTag.bind(this.transfers);
        this.removeTransferTag = this.transfers.removeTransferTag.bind(this.transfers);

        // Income methods
        this.getIncomeCategories = this.incomes.getIncomeCategories.bind(this.incomes);
        this.getIncomeCategory = this.incomes.getIncomeCategory.bind(this.incomes);
        this.createIncomeCategory = this.incomes.createIncomeCategory.bind(this.incomes);
        this.updateIncomeCategory = this.incomes.updateIncomeCategory.bind(this.incomes);
        this.deleteIncomeCategory = this.incomes.deleteIncomeCategory.bind(this.incomes);

        this.getIncomes = this.incomes.getIncomes.bind(this.incomes);
        this.getIncome = this.incomes.getIncome.bind(this.incomes);
        this.createIncome = this.incomes.createIncome.bind(this.incomes);
        this.updateIncome = this.incomes.updateIncome.bind(this.incomes);
        this.deleteIncome = this.incomes.deleteIncome.bind(this.incomes);

        this.getIncomeTags = this.incomes.getIncomeTags.bind(this.incomes);
        this.addIncomeTag = this.incomes.addIncomeTag.bind(this.incomes);
        this.removeIncomeTag = this.incomes.removeIncomeTag.bind(this.incomes);

        // TODO: Expense methods
        // this.getExpense = this.expenses.getExpense.bind(this.expenses)
        // this.getExpenses = this.expenses.getExpenses.bind(this.expenses)
        // this.createExpense = this.expenses.createExpense.bind(this.expenses)
        // this.updateExpense = this.expenses.updateExpense.bind(this.expenses)
        // this.deleteExpense = this.expenses.deleteExpense.bind(this.expenses)
        //
        // this.getExpenseItem = this.expenses.getExpenseItem.bind(this.expenses) // not implemented in backend
        // this.getExpenseItems = this.expenses.getExpenseItems.bind(this.expenses)
        // this.createExpenseItem = this.expenses.createExpenseItem.bind(this.expenses)
        // this.updateExpenseItem = this.expenses.updateExpenseItem.bind(this.expenses)
        // this.deleteExpenseItem = this.expenses.deleteExpenseItem.bind(this.expenses)
        //
        // this.getExpensePaymentSplit = this.expenses.getExpensePaymentSplit.bind(this.expenses) // not implemented in backend
        // this.getExpensePaymentSplits = this.expenses.getExpensePaymentSplits.bind(this.expenses)
        // this.createExpensePaymentSplits = this.expenses.createExpensePaymentSplits.bind(this.expenses)
        // this.updateExpensePaymentSplits = this.expenses.updateExpensePaymentSplits.bind(this.expenses)
        // this.deleteExpensePaymentSplits = this.expenses.deleteExpensePaymentSplits.bind(this.expenses)

        // this.getExpenseTags = this.incomes.getExpenseTags.bind(this.expenses);
        // this.addExpenseTag = this.incomes.addExpenseTag.bind(this.expenses);
        // this.removeExpenseTag = this.incomes.removeExpenseTag.bind(this.expenses);

        // TODO: Tags methods, consider if tag assoc methods should be here or in transactions (probably should be here)
        // this.getTag = this.tags.getTag.bind(this.tags)
        // this.getTags = this.tags.getTags.bind(this.tags)
        // this.createTag = this.tags.createTag.bind(this.tags)
        // this.updateTag = this.tags.updateTag.bind(this.tags)
        // this.deleteTag = this.tags.deleteTag.bind(this.tags)
    }
}

// Create and export API service instance
const api = new ApiService();
export default api; 