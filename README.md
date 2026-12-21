# PostureCare

PostureCare คือระบบคัดกรองออฟฟิศซินโดรมด้วย Human Pose Estimation ที่ช่วยประเมินท่าทางและติดตามผลการประเมินของผู้ใช้งานผ่านเว็บแอปพลิเคชัน

## 1. ภาพรวมโครงงาน

- **รหัสทีม ENGSE601:** T16
- **ระบบทำอะไร:** ระบบรับภาพจากกล้องเพื่อนำมาวิเคราะห์ท่าทางของผู้ใช้งานด้วย Human Pose Estimation และคำนวณผลการคัดกรองจากข้อมูลการประเมินและแบบสอบถาม ระบบสามารถแสดงผลการประเมิน คำแนะนำ และบันทึกประวัติเพื่อติดตามผลย้อนหลังได้
- **ผู้ใช้หลัก:** ผู้รับการประเมิน และผู้ประเมิน
- **หน่วยงานหรือผู้ใช้จริงที่ร่วมโครงงาน:** ยังไม่มีการระบุหน่วยงานหรือผู้ใช้จริงที่ร่วมโครงงาน
- **สถานะตอนนี้:** อยู่ระหว่างการพัฒนา Prototype โดยมี Dashboard, New Assessment, การวิเคราะห์ภาพจากกล้อง Front View และ Side View, การคำนวณคะแนน การบันทึกผล และหน้า History/Assessment Detail ที่เชื่อมต่อ API แล้ว
- **ระบบที่ deploy แล้ว:** ยังไม่มี (ใช้งานผ่าน Localhost)

## 2. ทีมและหน้าที่

| สมาชิก | GitHub | บทบาทในโครงงาน | ฟีเจอร์หรือโมดูลที่รับผิดชอบ | งาน V&V ที่รับผิดชอบ |
|---|---|---|---|---|
| นายจักรภัทร พรมทา| `Ch4kkapatPR` | AI , backend | 	Flask API, การบันทึกข้อมูล, Camera Processing | ทดสอบ API, การตรวจสอบข้อมูลนำเข้า และการทำงานร่วมกับฐานข้อมูล, ทดสอบการตรวจจับ Landmark |
| นายไตรภพ ก๋องใจ| `ChaTemtp` | Frontend, QA  | Dashboard, หน้า New Assessment, History และ Assessment Detail, วางแผนและดำเนินการทดสอบระบบ | ทดสอบการแสดงผล UI, จัดทำ Test Case  |


- **อาจารย์ที่ปรึกษาโครงงาน:** อาจารย์อรษา สิระษากมล

## 3. เทคโนโลยีและการรันระบบ

- **ภาษา เฟรมเวิร์ก และฐานข้อมูล:** Python 3.11, Flask, HTML, CSS, JavaScript, MediaPipe, OpenCV และ SQLite
- **บริการภายนอกที่ระบบใช้:** ใช้กล้องผ่าน Web Browser ด้วย MediaDevices API และประมวลผลผ่าน Backend API ของ Flask
- **สิ่งที่ต้องติดตั้งก่อน:** Python 3.11, pip และ Web Browser ที่รองรับการใช้งานกล้อง

### ติดตั้งและรันบนเครื่องตัวเอง

```bash
# Clone repository
git clone https://github.com/ch4kkapatPR/PostureCare.git

# เข้าโฟลเดอร์โปรเจกต์
cd PostureCare

# สร้าง Virtual Environment
python -m venv .venv

# เปิดใช้งาน Virtual Environment (Windows)
.venv\Scripts\activate

# ติดตั้ง dependencies
pip install -r requirements.txt

# เริ่มต้นระบบ
python app.py
```

เปิด Web Browser และเข้าใช้งานผ่าน URL ที่ Flask แสดงใน Terminal เช่น `http://127.0.0.1:5000`

### รันชุดทดสอบ

```bash
# ปัจจุบันยังไม่มีชุด Automated Test ที่กำหนดไว้
# อยู่ระหว่างการจัดทำแผนและกรณีทดสอบในกระบวนการ V&V
```

> หมายเหตุ: คำสั่งติดตั้งและรันข้างต้นควรตรวจสอบกับไฟล์ใน Repository จริงก่อนใช้งาน โดยเฉพาะชื่อไฟล์เริ่มต้นระบบและ dependencies

## 4. เอกสารของโครงงาน

| เอกสาร | ไฟล์ใน repo | ฉบับหรือสถานะ |
|---|---|---|
| แบบเสนอโครงงาน | [docs/srs/proposal.pdf](docs/srs/proposal.pdf) | ฉบับล่าสุด |
| SRS และ RTM | [docs/srs/](docs/srs/) | อยู่ระหว่างจัดทำ/ปรับปรุง |
| เอกสารออกแบบ | [docs/design/](docs/design/) |  |
| V&V Profile | [docs/vv/00-vv-profile.md](docs/vv/00-vv-profile.md) | ตรวจสอบฉบับล่าสุด |
| V&V Strategy | [docs/vv/02-vv-strategy.md](docs/vv/02-vv-strategy.md) | 1.0 |
| จุดตรวจ CP1–CP5 | [docs/vv/](docs/vv/) | ดำเนินการตามกำหนดรายวิชา |

## 5. การทำงานร่วมกันและการแจ้งข้อบกพร่อง

- **branch หลัก:** `main`
- **วิธีรวมโค้ด:** 
- **CI ที่รันทุก Pull Request:** GitHub Actions ใช้ Ruff ตรวจสอบโค้ด Python อัตโนมัติ
- **แจ้งข้อบกพร่อง:** เปิด Issue ใน GitHub Repository พร้อมติดป้าย `type:defect` และเลือกป้ายความรุนแรงหนึ่งป้าย ได้แก่ `severity:critical`, `severity:major` หรือ `severity:minor`
- **รุ่นของเอกสาร:** ใช้ Git Tag เพื่อระบุรุ่นเอกสาร เช่น `srs-v1.0`, `srs-v1.1` และ `vv-strategy-v1.0`

## Code Quality and Pull Request Review

### Static Code Analysis
- This project uses Ruff for Python code linting.
- Ruff configuration is maintained in `pyproject.toml`.
- Run `ruff check .` locally before submitting a pull request.
- GitHub Actions automatically runs Ruff on every pull request.

### Pull Request Review Policy
- All changes to the `main` branch must be submitted through a Pull Request.
- At least one reviewer from another team must review the Pull Request.
- The reviewer must inspect the changes and provide feedback or approval.
- The author must address review feedback before merging.
- Reviewers are responsible for reviewing and commenting only; they must not push code changes on behalf of the author.
- Pull Requests should only be merged after the lint check passes and the required review is approved.
