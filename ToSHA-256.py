import hashlib

text = input("請輸入要轉換的文字：")
hash_result = hashlib.sha256(text.encode('utf-8')).hexdigest()

print(f"SHA-256 結果：\n{hash_result}")