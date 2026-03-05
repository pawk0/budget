with open('backend/tests/test_currencies/test_api.py', 'r') as f:
    content = f.read()

content = content.replace("    client = auth_client\n", "")
with open('backend/tests/test_currencies/test_api.py', 'w') as f:
    f.write(content)
