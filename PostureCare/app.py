
# ============================================================
# 1. IMPORTS
# ============================================================

import math

import math

from flask import Flask, render_template, request, jsonify, send_from_directory
from pathlib import Path
from datetime import datetime

import sqlite3
import json
import uuid
import base64
import re
import threading


# ============================================================
# 2. PATH CONFIGURATION
# ============================================================

ROOT = Path(__file__).resolve().parent

# User data directory
DATA_DIR = Path.home() / "AppData" / "Local" / "PostureCare"

# Database and image storage
DB_PATH = DATA_DIR / "posturecare.db"
UPLOADS = DATA_DIR / "uploads"

# Create directories if they do not exist
DATA_DIR.mkdir(parents=True, exist_ok=True)
UPLOADS.mkdir(parents=True, exist_ok=True)

print("ROOT:", ROOT)
print("DATA_DIR:", DATA_DIR)
print("DB_PATH:", DB_PATH)
print("UPLOADS:", UPLOADS)


# ============================================================
# 3. FLASK CONFIGURATION
# ============================================================

app = Flask(__name__)

app.config["MAX_CONTENT_LENGTH"] = 12 * 1024 * 1024


# REAL-TIME POSE DETECTION
realtime_pose_model = None
realtime_pose_lock = threading.Lock()

# ============================================================
# 4. DATABASE CONNECTION
# ============================================================

def connect():
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row

    return connection




def init_db():
    with connect() as connection:

        # Patient records
        connection.execute("""
            CREATE TABLE IF NOT EXISTS patients (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                patient_code TEXT UNIQUE NOT NULL,
                patient_name TEXT NOT NULL,
                age INTEGER,
                occupation TEXT,
                created_at TEXT NOT NULL
            )
        """)

        # Existing assessment table
        connection.execute("""
            CREATE TABLE IF NOT EXISTS assessments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                code TEXT UNIQUE,
                patient_name TEXT NOT NULL,
                age INTEGER,
                occupation TEXT,
                symptom_area TEXT,
                pain_level TEXT,
                symptom_frequency TEXT,
                sitting_hours REAL,
                front_image TEXT,
                side_image TEXT,
                front_metrics TEXT,
                side_metrics TEXT,
                symptom_areas TEXT,
                symptom_types TEXT,
                recommendations TEXT,
                front_status TEXT,
                side_status TEXT,
                overall_status TEXT,
                created_at TEXT
            )
        """)

        # Detect existing columns
        existing = {
            row["name"]
            for row in connection.execute(
                "PRAGMA table_info(assessments)"
            ).fetchall()
        }

        # Add missing columns without deleting existing data
        new_columns = {
            "symptom_areas": "TEXT",
            "symptom_types": "TEXT",
            "recommendations": "TEXT",
            "questionnaire_score": "INTEGER",
            "front_score": "INTEGER",
            "side_score": "INTEGER",
            "combined_score": "INTEGER",
            "patient_id": "INTEGER"
        }

        for column, data_type in new_columns.items():
            if column not in existing:
                connection.execute(
                    f"ALTER TABLE assessments ADD COLUMN {column} {data_type}"
                )

        # Link old assessments to separate patient records.
        # Do not merge records based on matching names.
        old_rows = connection.execute("""
            SELECT id, patient_name, age, occupation, created_at
            FROM assessments
            WHERE patient_id IS NULL
            ORDER BY id
        """).fetchall()

        for row in old_rows:
            patient_code = (
                "PT-LEGACY-" + uuid.uuid4().hex[:8].upper()
            )

            cursor = connection.execute("""
                INSERT INTO patients (
                    patient_code,
                    patient_name,
                    age,
                    occupation,
                    created_at
                )
                VALUES (?, ?, ?, ?, ?)
            """, (
                patient_code,
                row["patient_name"],
                row["age"],
                row["occupation"],
                row["created_at"] or datetime.now().isoformat(
                    timespec="seconds"
                )
            ))

            connection.execute("""
                UPDATE assessments
                SET patient_id = ?
                WHERE id = ?
            """, (cursor.lastrowid, row["id"]))

# ============================================================
# 5. POSE ANALYSIS
# ============================================================


def analyze_pose(path, view):

    # Import computer vision libraries
    try:
        import cv2
        import mediapipe as mp
        import math

    except ImportError:
        return {
            "available": False,
            "detected": False,
            "message": "ติดตั้ง OpenCV / MediaPipe ก่อน",
            "landmarks": [],
            "metrics": {}
        }

    # Read image
    img = cv2.imread(str(path))

    if img is None:
        return {
            "available": False,
            "detected": False,
            "message": "อ่านภาพไม่ได้",
            "landmarks": [],
            "metrics": {}
        }

    height, width = img.shape[:2]

    pose = mp.solutions.pose

    # Run MediaPipe Pose
    with pose.Pose(
        static_image_mode=True,
        model_complexity=1,
        min_detection_confidence=0.5
    ) as model:

        result = model.process(
            cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
        )

    # Check detected landmarks
    if not result.pose_landmarks:
        return {
            "available": True,
            "detected": False,
            "message": "ไม่พบ landmarks กรุณาจัดตำแหน่งกล้องใหม่",
            "landmarks": [],
            "metrics": {}
        }

    # Define landmark IDs
    landmark_ids = {
        "left_ear": pose.PoseLandmark.LEFT_EAR,
        "right_ear": pose.PoseLandmark.RIGHT_EAR,
        "left_shoulder": pose.PoseLandmark.LEFT_SHOULDER,
        "right_shoulder": pose.PoseLandmark.RIGHT_SHOULDER,
        "left_hip": pose.PoseLandmark.LEFT_HIP,
        "right_hip": pose.PoseLandmark.RIGHT_HIP
    }

    points = {}
    exported = []

    # Extract landmark coordinates
    for name, index in landmark_ids.items():

        point = result.pose_landmarks.landmark[index]

        points[name] = {
            "x": point.x * width,
            "y": point.y * height,
            "visibility": point.visibility
        }

        exported.append({
            "name": name,
            "x": round(point.x, 5),
            "y": round(point.y, 5),
            "visibility": round(point.visibility, 4)
        })

    metrics = {}

    # Front View Analysis
    if view == "front":

        left = points["left_shoulder"]
        right = points["right_shoulder"]

        dx = right["x"] - left["x"]
        dy = right["y"] - left["y"]

        shoulder_angle = math.degrees(
            math.atan2(abs(dy), abs(dx))
        )

        metrics = {
            "shoulder_line_angle_deg": round(
                shoulder_angle, 2
            ),
            "description": "ขนาดมุมเอียงของแนวไหล่จากภาพด้านหน้า"
        }

        # Side View Analysis
    elif view == "side":

        # Get ear and shoulder landmarks
        left_ear = points["left_ear"]
        right_ear = points["right_ear"]

        left_shoulder = points["left_shoulder"]
        right_shoulder = points["right_shoulder"]

        # Select matching ear and shoulder pairs
        left_pair_score = (
            left_ear["visibility"] +
            left_shoulder["visibility"]
        )

        right_pair_score = (
            right_ear["visibility"] +
            right_shoulder["visibility"]
        )

        if left_pair_score >= right_pair_score:
            ear = left_ear
            shoulder = left_shoulder
            selected_side = "left"
        else:
            ear = right_ear
            shoulder = right_shoulder
            selected_side = "right"

        # Calculate signed ear-shoulder angle
        dx = ear["x"] - shoulder["x"]
        dy = shoulder["y"] - ear["y"]

        signed_angle = math.degrees(
            math.atan2(dx, dy)
        )

        angle = abs(signed_angle)

        metrics = {
            "ear_shoulder_alignment_proxy_deg": round(
                angle, 2
            ),
            "ear_shoulder_signed_angle_deg": round(
                signed_angle, 2
            ),
            "selected_side": selected_side,
            "selected_ear_visibility": round(
                ear["visibility"], 4
            ),
            "selected_shoulder_visibility": round(
                shoulder["visibility"], 4
            ),
            "description": (
                "มุมแนวหูเทียบไหล่จาก Landmark ด้านเดียวกัน "
                "ไม่ใช่ CVA ทางคลินิก"
            )
        }

    else:
        return {
            "available": True,
            "detected": False,
            "message": "ประเภทภาพไม่ถูกต้อง ต้องเป็น front หรือ side",
            "landmarks": exported,
            "metrics": {}
        }

    # Return analysis result
    return {
        "available": True,
        "detected": True,
        "message": "ตรวจพบจุดสำคัญของร่างกาย",
        "landmarks": exported,
        "metrics": metrics
    }

# ============================================================
# 6. IMAGE STORAGE
# ============================================================

def save_image(data, view):

    # Validate Base64 image format
    match = re.match(
        r"^data:image/(png|jpeg|jpg);base64,(.+)$",
        data or ""
    )

    if not match:
        raise ValueError("รูปแบบภาพไม่ถูกต้อง")

    # Decode Base64 image
    raw = base64.b64decode(
        match.group(2),
        validate=True
    )

    if len(raw) > 8 * 1024 * 1024:
        raise ValueError("ภาพมีขนาดใหญ่เกินไป")

    # Generate image filename
    extension = (
        "jpg"
        if match.group(1) in ("jpeg", "jpg")
        else "png"
    )

    filename = f"{view}_{uuid.uuid4().hex}.{extension}"

    image_path = UPLOADS / filename
    image_path.write_bytes(raw)

    return filename, image_path


# ============================================================
# 7. WEB ROUTES
# ============================================================



@app.get("/")
def home():
    return render_template("index.html")


# ============================================================
# 8. ASSESSMENT API
# ============================================================

@app.get("/api/assessments")
def list_assessments():

    with connect() as connection:
        rows = connection.execute("""
            SELECT
                a.code,
                a.patient_id,
                p.patient_code,
                a.patient_name,
                a.overall_status,
                a.combined_score,
                a.created_at
            FROM assessments a
            LEFT JOIN patients p
                ON a.patient_id = p.id
            ORDER BY a.id DESC
        """).fetchall()

    return jsonify([dict(row) for row in rows])


@app.get("/api/assessments/<code>")
def get_assessment(code):

    with connect() as connection:

        row = connection.execute("""
            SELECT *
            FROM assessments
            WHERE code = ?
        """, (code,)).fetchone()

    # Return 404 when the assessment does not exist
    if row is None:
        return jsonify({
            "error": "ไม่พบข้อมูลการประเมิน"
        }), 404

    assessment = dict(row)

    # Convert stored JSON strings into Python objects
    json_fields = [
        "front_metrics",
        "side_metrics",
        "symptom_areas",
        "symptom_types",
        "recommendations"
    ]

    for field in json_fields:
        try:
            assessment[field] = json.loads(
                assessment[field] or "null"
            )
        except (json.JSONDecodeError, TypeError):
            assessment[field] = None

    # Create image URLs
    assessment["front_image_url"] = (
        f"/uploads/{assessment['front_image']}"
        if assessment.get("front_image")
        else None
    )

    assessment["side_image_url"] = (
        f"/uploads/{assessment['side_image']}"
        if assessment.get("side_image")
        else None
    )

    return jsonify(assessment)


@app.post("/api/landmarks")
def realtime_landmarks():

    global realtime_pose_model

    data = request.get_json(silent=True) or {}

    # Validate camera view
    if data.get("view") not in ("front", "side"):
        return jsonify({
            "error": "view ไม่ถูกต้อง"
        }), 400

    # Validate image format
    image_data = data.get("image", "")

    match = re.match(
        r"^data:image/jpeg;base64,(.+)$",
        image_data
    )

    if not match:
        return jsonify({
            "error": "รูปแบบภาพไม่ถูกต้อง"
        }), 400

    try:
        import cv2
        import mediapipe as mp
        import numpy as np

        # Decode Base64 image
        raw = base64.b64decode(
            match.group(1),
            validate=True
        )

        if len(raw) > 2 * 1024 * 1024:
            return jsonify({
                "error": "ภาพมีขนาดใหญ่เกินไป"
            }), 400

        # Convert image bytes to OpenCV image
        image_array = np.frombuffer(
            raw,
            dtype=np.uint8
        )

        image = cv2.imdecode(
            image_array,
            cv2.IMREAD_COLOR
        )

        if image is None:
            return jsonify({
                "error": "อ่านภาพไม่ได้"
            }), 400

        height, width = image.shape[:2]

        # Convert BGR to RGB
        rgb_image = cv2.cvtColor(
            image,
            cv2.COLOR_BGR2RGB
        )

        # Process frame with MediaPipe
        with realtime_pose_lock:

            if realtime_pose_model is None:

                realtime_pose_model = (
                    mp.solutions.pose.Pose(
                        static_image_mode=False,
                        model_complexity=1,
                        min_detection_confidence=0.5,
                        min_tracking_confidence=0.5
                    )
                )

            result = realtime_pose_model.process(
                rgb_image
            )

        # Check detection result
        if not result.pose_landmarks:
            return jsonify({
                "detected": False,
                "landmarks": []
            })

        # Export all 33 landmarks
        landmarks = []

        for index, point in enumerate(
            result.pose_landmarks.landmark
        ):

            landmarks.append({
                "id": index,
                "x": round(point.x, 5),
                "y": round(point.y, 5),
                "z": round(point.z, 5),
                "visibility": round(
                    point.visibility,
                    4
                )
            })

        return jsonify({
            "detected": True,
            "width": width,
            "height": height,
            "landmarks": landmarks
        })

    except ImportError:
        return jsonify({
            "error": "กรุณาติดตั้ง OpenCV และ MediaPipe"
        }), 500

    except Exception as error:
        return jsonify({
            "error": str(error)
        }), 500

@app.post("/api/analyze")
def analyze():

    data = request.get_json(force=True)

    # Validate camera view
    if data.get("view") not in ("front", "side"):
        return jsonify({
            "error": "view ไม่ถูกต้อง"
        }), 400

    try:
        filename, image_path = save_image(
            data.get("image"),
            data["view"]
        )

        result = analyze_pose(
            image_path,
            data["view"]
        )

        result["image"] = filename

        return jsonify(result)

    except Exception as error:
        return jsonify({
            "error": str(error)
        }), 400


# ============================================================
# PATIENT API
# ============================================================

@app.get("/api/patients")
def list_patients():
    with connect() as connection:
        rows = connection.execute("""
            SELECT
                p.id,
                p.patient_code,
                p.patient_name,
                p.age,
                p.occupation,
                p.created_at,
                COUNT(a.id) AS assessment_count,
                MAX(a.created_at) AS latest_assessment
            FROM patients p
            LEFT JOIN assessments a
                ON a.patient_id = p.id
            GROUP BY p.id
            ORDER BY p.id DESC
        """).fetchall()

    return jsonify([dict(row) for row in rows])


@app.post("/api/patients")
def create_patient():
    data = request.get_json(silent=True) or {}

    name = data.get("patient_name", "").strip()

    if not name:
        return jsonify({
            "error": "กรุณากรอกชื่อผู้เข้ารับการประเมิน"
        }), 400

    now = datetime.now().isoformat(timespec="seconds")

    with connect() as connection:
        patient_code = (
            "PT-" + uuid.uuid4().hex[:8].upper()
        )

        cursor = connection.execute("""
            INSERT INTO patients (
                patient_code,
                patient_name,
                age,
                occupation,
                created_at
            )
            VALUES (?, ?, ?, ?, ?)
        """, (
            patient_code,
            name,
            data.get("age") or None,
            data.get("occupation") or None,
            now
        ))

        patient_id = cursor.lastrowid

    return jsonify({
        "ok": True,
        "patient_id": patient_id,
        "patient_code": patient_code
    }), 201


@app.get("/api/patients/<patient_code>")
def get_patient(patient_code):
    with connect() as connection:
        patient = connection.execute("""
            SELECT *
            FROM patients
            WHERE patient_code = ?
        """, (patient_code,)).fetchone()

        if patient is None:
            return jsonify({
                "error": "ไม่พบข้อมูลผู้เข้ารับการประเมิน"
            }), 404

        assessments = connection.execute("""
            SELECT
                code,
                created_at,
                questionnaire_score,
                front_score,
                side_score,
                combined_score,
                overall_status
            FROM assessments
            WHERE patient_id = ?
            ORDER BY created_at ASC, id ASC
        """, (patient["id"],)).fetchall()

    return jsonify({
        "patient": dict(patient),
        "assessments": [dict(row) for row in assessments]
    })

@app.post("/api/assessments")
def create():

    data = request.get_json(force=True)
    patient_id = data.get("patient_id")

    if not patient_id:
        return jsonify({
            "error": "กรุณาเลือกหรือสร้างผู้เข้ารับการประเมิน"
        }), 400

    with connect() as connection:
        patient = connection.execute("""
            SELECT *
            FROM patients
            WHERE id = ?
        """, (patient_id,)).fetchone()

    if not patient:
        return jsonify({
            "error": "ไม่พบข้อมูลผู้เข้ารับการประเมิน"
        }), 404

    # Validate patient name
    patient_name = data.get("patient_name", "")

    if not isinstance(patient_name, str) or not patient_name.strip():
        return jsonify({
            "error": "กรุณากรอกชื่อ"
        }), 400

    # Validate assessment statuses
    allowed_statuses = {
        "Normal",
        "Warning",
        "Danger"
    }

    front_status = data.get("front_status")
    side_status = data.get("side_status")

    if (
        front_status not in allowed_statuses
        or side_status not in allowed_statuses
    ):
        return jsonify({
            "error": "สถานะไม่ถูกต้อง"
        }), 400

    # Validate combined scores
    try:
        questionnaire_score = int(data["questionnaire_score"])
        front_score = int(data["front_score"])
        side_score = int(data["side_score"])
        combined_score = int(data["combined_score"])

    except (KeyError, TypeError, ValueError):
        return jsonify({
            "error": "ข้อมูลคะแนนไม่ครบหรือไม่ถูกต้อง"
        }), 400

    if not (
        0 <= questionnaire_score <= 100
        and front_score in (0, 10, 20)
        and side_score in (0, 10, 20)
        and 0 <= combined_score <= 100
    ):
        return jsonify({
            "error": "คะแนนอยู่นอกช่วงที่กำหนด"
        }), 400

    # Calculate expected combined score
    expected_score = round(
        questionnaire_score * 0.60
        + front_score
        + side_score
    )

    if combined_score != expected_score:
        return jsonify({
            "error": "คะแนน Combined Score ไม่ตรงกับคะแนนส่วนประกอบ"
        }), 400

    # Determine overall status from combined score
    if combined_score >= 60:
        overall_status = "Danger"
    elif combined_score >= 30:
        overall_status = "Warning"
    else:
        overall_status = "Normal"

    # Generate assessment code
    code = (
        "PC-"
        + datetime.now().strftime("%Y%m%d-%H%M%S")
        + "-"
        + uuid.uuid4().hex[:4].upper()
    )

    # Save assessment to database
    with connect() as connection:

        connection.execute("""
             INSERT INTO assessments (
                code,
                patient_id,
                patient_name,
                age,
                occupation,
                symptom_area,
                pain_level,
                symptom_frequency,
                sitting_hours,
                front_image,
                side_image,
                front_metrics,
                side_metrics,
                symptom_areas,
                symptom_types,
                recommendations,
                front_status,
                side_status,
                overall_status,
                questionnaire_score,
                front_score,
                side_score,
                combined_score,
                created_at
            )
            VALUES (
                ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
                ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
            )
        """, (
            code,
            patient_id,
            patient_name.strip(),
            data.get("age"),
            data.get("occupation"),
            ", ".join(data.get("symptom_areas", [])),
            data.get("pain_level"),
            data.get("symptom_frequency"),
            data.get("sitting_hours"),
            data.get("front_image"),
            data.get("side_image"),

            json.dumps(
                data.get("front_metrics", {}),
                ensure_ascii=False
            ),

            json.dumps(
                data.get("side_metrics", {}),
                ensure_ascii=False
            ),

            json.dumps(
                data.get("symptom_areas", []),
                ensure_ascii=False
            ),

            json.dumps(
                data.get("symptom_types", []),
                ensure_ascii=False
            ),

            json.dumps(
                data.get("recommendations", []),
                ensure_ascii=False
            ),

            front_status,
            side_status,
            overall_status,
            questionnaire_score,
            front_score,
            side_score,
            combined_score,
            datetime.now().isoformat(timespec="seconds")
        ))

    return jsonify({
        "ok": True,
        "code": code,
        "overall_status": overall_status,
        "combined_score": combined_score
    }), 201

# ============================================================
# 9. UPLOAD ROUTE
# ============================================================

@app.get("/uploads/<path:name>")
def uploads(name):
    return send_from_directory(UPLOADS, name)


# ============================================================
# 10. APPLICATION ENTRY POINT
# ============================================================

if __name__ == "__main__":

    init_db()

    app.run(
        host="127.0.0.1",
        port=5000,
        debug=True
    )
