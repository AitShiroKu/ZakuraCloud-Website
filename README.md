# Cloud API File Download Server

เว็บเซิร์ฟเวอร์สำหรับ API ดึงไฟล์ที่มีระบบความปลอดภัยและจำกัดความเร็วในการดาวน์โหลด

## ฟีเจอร์

- ✅ **API ดึงไฟล์** - ทุกไฟล์ใน folder `data` สามารถ download ได้
- ✅ **Rate Limiting** - จำกัด 1024 requests ต่อ 1 นาที ต่อ 1 IP
- ✅ **Download Speed Limiting** - จำกัดความเร็วในการดาวน์โหลดต่อ 1 request
- ✅ **Path Protection** - ป้องกัน directory traversal attacks
- ✅ **Security Headers** - ใช้ Helmet สำหรับความปลอดภัย
- ✅ **CORS Support** - รองรับ Cross-Origin requests
- ✅ **File Streaming** - ดึงไฟล์แบบ streaming เพื่อประสิทธิภาพ
- ✅ **File Logging** - บันทึกการ download และ events ลงไฟล์
- ✅ **Log Management** - API สำหรับดูและจัดการ log files
- ✅ **Environment Configuration** - รองรับการตั้งค่าผ่าน .env file
- ✅ **Multiple URL Formats** - รองรับหลายรูปแบบ URL

## การติดตั้ง

1. ติดตั้ง dependencies:
```bash
npm install
```

2. สร้างไฟล์ `.env` (ดูตัวอย่างด้านล่าง):
```bash
# สร้างไฟล์ .env ในโฟลเดอร์หลัก
```

3. ใส่ไฟล์ที่ต้องการให้ download ได้ใน folder `data`

## การตั้งค่า (.env)

สร้างไฟล์ `.env` ในโฟลเดอร์หลักของโปรเจค:

```env
# Server Configuration
PORT=3002
DATA_DIR=./data

# Rate Limiting Configuration
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX_REQUESTS=1024

# Security Configuration
ENABLE_CORS=true
ENABLE_HELMET=true

# Logging Configuration
ENABLE_LOGGING=true
ENABLE_FILE_LOGGING=true
LOG_LEVEL=info
LOG_DIR=./logs
LOG_RETENTION_DAYS=30

# Download Speed Limiting Configuration
ENABLE_SPEED_LIMIT=true
DOWNLOAD_SPEED_LIMIT_KBPS=1024
DOWNLOAD_SPEED_LIMIT_MBPS=1
```

### การตั้งค่าความเร็วในการดาวน์โหลด

- `ENABLE_SPEED_LIMIT=true` - เปิด/ปิดการจำกัดความเร็ว
- `DOWNLOAD_SPEED_LIMIT_MBPS=1` - จำกัดความเร็วที่ 1 MB/s
- `DOWNLOAD_SPEED_LIMIT_KBPS=1024` - จำกัดความเร็วที่ 1024 KB/s

### การตั้งค่า Logging

- `ENABLE_LOGGING=true` - เปิด/ปิดการ logging
- `ENABLE_FILE_LOGGING=true` - เปิด/ปิดการบันทึก log ลงไฟล์
- `LOG_DIR=./logs` - โฟลเดอร์ที่เก็บ log files
- `LOG_RETENTION_DAYS=30` - จำนวนวันที่เก็บ log files (ลบไฟล์เก่า)

**ตัวอย่างการตั้งค่า:**
- `DOWNLOAD_SPEED_LIMIT_MBPS=5` = 5 MB/s
- `DOWNLOAD_SPEED_LIMIT_MBPS=0.5` = 500 KB/s
- `ENABLE_SPEED_LIMIT=false` = ไม่จำกัดความเร็ว
- `ENABLE_FILE_LOGGING=false` = ไม่บันทึก log ลงไฟล์
- `LOG_RETENTION_DAYS=7` = เก็บ log 7 วัน

## การใช้งาน

### เริ่มต้นเซิร์ฟเวอร์

```bash
# Development mode
npm run dev

# Production mode
npm start
```

เซิร์ฟเวอร์จะทำงานที่ `http://localhost:3000` (หรือ port ที่กำหนดใน .env)

### API Endpoints

#### 1. ดูข้อมูล API
```
GET /
```

#### 2. ตรวจสอบสถานะเซิร์ฟเวอร์
```
GET /health
```

#### 3. ดูรายการไฟล์ทั้งหมด
```
GET /api/files
```

#### 4. Download ไฟล์ผ่าน API (รูปแบบเดิม)
```
GET /api/download/:filename
```

#### 5. Direct Download Link (รูปแบบเดิม)
```
GET /download/:filename
```

#### 6. Download ไฟล์จาก data folder (รูปแบบใหม่)
```
GET /data/:filename
```

#### 7. Download ไฟล์จาก data folder ผ่าน API (รูปแบบใหม่)
```
GET /api/data/:filename
```

#### 8. Log Management
```
GET /api/logs                    # ดูรายการ log files
GET /api/logs/:filename          # ดูเนื้อหา log file
POST /api/logs/clean            # ลบ log files เก่า
```

### รูปแบบ URL ที่รองรับ

#### รูปแบบเดิม (ไม่มี /data/ ใน URL):
```
http://localhost:3002/download/example.txt
http://localhost:3002/download/folder/file.pdf
http://localhost:3002/api/download/example.txt
http://localhost:3002/api/download/folder/file.pdf
```

#### รูปแบบใหม่ (มี /data/ ใน URL):
```
http://localhost:3002/data/example.txt
http://localhost:3002/data/folder/file.pdf
http://localhost:3002/api/data/example.txt
http://localhost:3002/api/data/folder/file.pdf
```

### ตัวอย่างการใช้งาน

#### ดึงรายการไฟล์
```bash
curl http://localhost:3002/api/files
```

#### Download ไฟล์ (รูปแบบเดิม)
```bash
# ผ่าน API
curl -O http://localhost:3002/api/download/example.txt

# Direct link
curl -O http://localhost:3002/download/example.txt
```

#### Download ไฟล์ (รูปแบบใหม่)
```bash
# ผ่าน API
curl -O http://localhost:3002/api/data/example.txt

# Direct link
curl -O http://localhost:3002/data/example.txt
```

#### จัดการ Log Files
```bash
# ดูรายการ log files
curl http://localhost:3002/api/logs

# ดูเนื้อหา log file (100 บรรทัดล่าสุด)
curl http://localhost:3002/api/logs/cloud-api-2024-01-15.log

# ดูเนื้อหา log file (50 บรรทัดล่าสุด)
curl "http://localhost:3002/api/logs/cloud-api-2024-01-15.log?lines=50"

# ลบ log files เก่า (เก็บ 7 วัน)
curl -X POST http://localhost:3002/api/logs/clean \
  -H "Content-Type: application/json" \
  -d '{"daysToKeep": 7}'
```

#### ใช้ใน JavaScript
```javascript
// ดึงรายการไฟล์
fetch('http://localhost:3002/api/files')
  .then(response => response.json())
  .then(data => console.log(data.files));

// Download ไฟล์ (รูปแบบเดิม)
window.open('http://localhost:3002/download/example.txt');

// Download ไฟล์ (รูปแบบใหม่)
window.open('http://localhost:3002/data/example.txt');

// ดู log files
fetch('http://localhost:3002/api/logs')
  .then(response => response.json())
  .then(data => console.log(data.logFiles));
```

## ระบบความปลอดภัย

### Rate Limiting
- จำกัด 1024 requests ต่อ 1 นาที ต่อ 1 IP
- หากเกิน limit จะได้รับ error message

### Download Speed Limiting
- จำกัดความเร็วในการดาวน์โหลดต่อ 1 request
- ป้องกันการใช้งาน bandwidth มากเกินไป
- รองรับการตั้งค่าผ่าน environment variables

### Path Protection
- ป้องกัน directory traversal attacks (เช่น `../../../etc/passwd`)
- ตรวจสอบว่าไฟล์อยู่ใน folder `data` เท่านั้น
- ใช้ `path.normalize()` และ `path.resolve()` เพื่อความปลอดภัย
- **สำคัญ:** แม้ URL จะเริ่มด้วย `/data/` แต่ระบบจะไม่ให้เข้าถึงไฟล์นอก folder `data` จริง

### Security Headers
- ใช้ Helmet middleware สำหรับ security headers
- ป้องกัน XSS, CSRF และการโจมตีอื่นๆ

## ระบบ Logging

### Log Files
- บันทึกในโฟลเดอร์ `./logs/`
- รูปแบบไฟล์: `cloud-api-YYYY-MM-DD.log`
- เก็บข้อมูล: timestamp, level, message, IP, filename, fileSize, userAgent, endpoint

### Log Levels
- **INFO** - ข้อมูลทั่วไป (server startup, config loaded)
- **WARN** - คำเตือน
- **ERROR** - ข้อผิดพลาด
- **DOWNLOAD** - การดาวน์โหลดไฟล์

### Log Management
- **Auto-cleanup** - ลบ log files เก่าอัตโนมัติ
- **API access** - ดูและจัดการ log ผ่าน API
- **Configurable retention** - ตั้งค่าจำนวนวันที่เก็บ log

### ตัวอย่าง Log Entry
```
[2024-01-15T10:30:45.123Z] | [DOWNLOAD] | Download completed | IP: 192.168.1.100 | File: example.txt | Size: 1024 bytes | UA: Mozilla/5.0... | Endpoint: Direct Download
```

## โครงสร้างไฟล์

```
CloudAPI/
├── app.ts              # ไฟล์หลักของเซิร์ฟเวอร์
├── config.ts           # การจัดการ configuration
├── utils/
│   ├── throttle.ts     # ระบบจำกัดความเร็วในการดาวน์โหลด
│   └── logger.ts       # ระบบ logging
├── public/
│   ├── index.html      # หน้าหลัก
│   └── 404.html        # หน้า File Not Found
├── package.json        # Dependencies และ scripts
├── tsconfig.json       # TypeScript configuration
├── README.md          # เอกสารนี้
├── .env               # Environment variables (สร้างเอง)
├── data/              # ไฟล์ที่สามารถ download ได้
└── logs/              # ไฟล์ logs (สร้างอัตโนมัติ)
    ├── cloud-api-2024-01-15.log
    ├── cloud-api-2024-01-16.log
    └── ...
```

## การตั้งค่า

### เปลี่ยน Port
```bash
# ใน .env file
PORT=8080
```

### ปิดการจำกัดความเร็ว
```bash
# ใน .env file
ENABLE_SPEED_LIMIT=false
```

### เปลี่ยนความเร็วในการดาวน์โหลด
```bash
# ใน .env file
DOWNLOAD_SPEED_LIMIT_MBPS=5  # 5 MB/s
```

### ปิดการบันทึก Log
```bash
# ใน .env file
ENABLE_FILE_LOGGING=false
```

### เปลี่ยนโฟลเดอร์ Log
```bash
# ใน .env file
LOG_DIR=./my-logs
```

### Environment Variables
- `PORT` - Port ที่เซิร์ฟเวอร์จะทำงาน (default: 3000)
- `DATA_DIR` - โฟลเดอร์ที่เก็บไฟล์ (default: ./data)
- `ENABLE_SPEED_LIMIT` - เปิด/ปิดการจำกัดความเร็ว (default: true)
- `DOWNLOAD_SPEED_LIMIT_MBPS` - ความเร็วสูงสุดใน MB/s (default: 1)
- `ENABLE_FILE_LOGGING` - เปิด/ปิดการบันทึก log ลงไฟล์ (default: true)
- `LOG_DIR` - โฟลเดอร์ที่เก็บ log files (default: ./logs)
- `LOG_RETENTION_DAYS` - จำนวนวันที่เก็บ log files (default: 30)

## การแก้ไขปัญหา

### ไฟล์ไม่พบ
- ตรวจสอบว่าไฟล์อยู่ใน folder `data`
- ตรวจสอบชื่อไฟล์และ path ให้ถูกต้อง
- ลองใช้ทั้งรูปแบบ URL เก่าและใหม่

### Rate Limit Error
- รอ 1 นาทีแล้วลองใหม่
- ตรวจสอบจำนวน requests ที่ส่ง

### Download Speed Too Slow
- ตรวจสอบการตั้งค่า `DOWNLOAD_SPEED_LIMIT_MBPS` ใน .env
- ปิดการจำกัดความเร็วโดยตั้ง `ENABLE_SPEED_LIMIT=false`

### Log Files ไม่ถูกสร้าง
- ตรวจสอบการตั้งค่า `ENABLE_FILE_LOGGING=true` ใน .env
- ตรวจสอบสิทธิ์การเขียนในโฟลเดอร์ `logs`
- ตรวจสอบการตั้งค่า `LOG_DIR` ใน .env

### Permission Error
- ตรวจสอบสิทธิ์การเข้าถึง folder `data`
- ตรวจสอบว่าเซิร์ฟเวอร์มีสิทธิ์อ่านไฟล์
- ตรวจสอบสิทธิ์การเขียนในโฟลเดอร์ `logs`

## การพัฒนา

### Development Mode
```bash
npm run dev
```
ใช้ nodemon เพื่อ auto-restart เมื่อมีการเปลี่ยนแปลง

### Build
```bash
npm run build
```
คอมไพล์ TypeScript เป็น JavaScript

## License

MIT License 