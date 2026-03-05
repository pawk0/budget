import re
with open('backend/tests/test_currencies/test_api.py', 'r') as f:
    content = f.read()

# Restore back to original client
content = re.sub(r'def test_update_currency_with_income_api\(auth_client, test_user, session\):', 'def test_update_currency_with_income_api(client, test_user, session):', content)
content = re.sub(r'def test_update_currency_with_expense_api\(auth_client, test_user, session\):', 'def test_update_currency_with_expense_api(client, test_user, session):', content)
content = re.sub(r'def test_update_currency_with_bank_account_api\(auth_client, test_user, session\):', 'def test_update_currency_with_bank_account_api(client, test_user, session):', content)
content = re.sub(r'def test_update_custom_currency_with_transactions_api\(auth_client, test_user, session\):', 'def test_update_custom_currency_with_transactions_api(client, test_user, session):', content)

# But wait, we need it to be authenticated. In `conftest.py`, is `client` authenticated?
# Let's check `test_currency_authentication`.
