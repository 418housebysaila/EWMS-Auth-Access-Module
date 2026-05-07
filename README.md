# EWMS-Auth-Access-Module-Vibe Code 🛡️

ระบบจัดการสิทธิ์การเข้าใช้งาน (Login & User Management) ที่มีความปลอดภัยสูง ออกแบบมาสำหรับ Google Apps Script

## คุณสมบัติเด่น
- **Beautiful Login UI**: หน้าล็อกอินที่ออกแบบมาให้พรีเมียมและรองรับ Mobile-first
- **SHA-256 Hashing**: เก็บข้อมูลรหัสผ่าน (PIN) แบบ Hash 256-bit ไม่เก็บรหัสจริงในฐานข้อมูล
- **Brute-force Protection**: ระบบล็อกบัญชีชั่วคราวหากกรอกรหัสผิดเกิน 5 ครั้ง (ป้องกันการสุ่มรหัส)
- **Session Control**: ระบบบริหารจัดการ Token ผ่าน CacheService (6 ชั่วโมง)
- **Ghost Super Admin**: ระบบบัญชีผู้ดูแลพิเศษ (Saila_admin) ที่มีความปลอดภัยสูงและซ่อนตัวตนจากแอดมินทั่วไป
- **Role-based Access**: แบ่งระดับสิทธิ์ระหว่าง ADMIN และ STAFF

## วิธีการติดตั้ง (Setup Guide)

### 1. เตรียม Google Sheet
สร้างชีทชื่อ `authorities` ใน Spreadsheet ของคุณ โดยมีหัวตารางดังนี้:
`Username` | `Name` | `Pin (Hashed)` | `email` | `Role`

### 2. ตั้งค่า Script Properties
ใน Google Apps Script Project:
- เพิ่ม Property: `SPREADSHEET_ID` และใส่ ID ของ Google Sheet ของคุณ

### 3. ตั้งค่าผู้ดูแลระบบคนแรก
1. Copy เนื้อหาใน `Code.gs` ไปวาง
2. ค้นหาฟังก์ชัน `setupInitialAdmin()`
3. แก้ไข `user` และ `pin` ตามต้องการ
4. กดปุ่ม **Run** เพื่อสร้างบัญชีแรก

### 4. การเชื่อมต่อหน้าบ้าน (Frontend)
Copy เนื้อหาใน `Auth_Component.html` ไปวาง และเรียกใช้ `window.onLoginSuccess` เพื่อเริ่มการทำงานของแอปหลังจากล็อกอินผ่าน:
```javascript
window.onLoginSuccess = function(res) {
  console.log('Login Success as:', res.name);
  // เริ่มโหลดข้อมูลแอปของคุณตรงนี้
};
```

---
พัฒนาโดย **Saila** - *Modular Extract from The9EWMS Project*
