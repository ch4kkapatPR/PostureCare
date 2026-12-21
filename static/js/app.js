
/* ========================================
   1. GLOBAL VARIABLES & HELPERS
======================================== */

const $ = (id) => document.getElementById(id);

const state = {
    streams: {},
    images: {},
    analysis: {},
    landmarks: {},
    detectionActive: {},
    patientId: null,
    patients: [],
    progressChart: null
};

function toast(message) {
    $("toast").textContent = message;
    $("toast").classList.remove("hidden");

    setTimeout(() => {
        $("toast").classList.add("hidden");
    }, 3000);
}

function status(front, side) {
    if (front === "Danger" || side === "Danger") {
        return "Danger";
    }

    if (front === "Warning" || side === "Warning") {
        return "Warning";
    }

    return "Normal";
}

function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}


/* ========================================
   2. NAVIGATION
======================================== */

function page(pageName) {
    document.querySelectorAll(".page").forEach((element) => {
        element.classList.toggle("hidden", element.id !== pageName);
    });

    const titles = {
        dashboard: "Dashboard",
        assessment: "New Assessment",
        patients: "Patients",
        progress: "Progress",
        history: "History",
        detail: "Assessment Detail"
    };

    $("title").textContent = titles[pageName] || pageName;

    document.querySelectorAll("[data-page]").forEach((button) => {
        button.classList.toggle(
            "active",
            button.dataset.page === pageName
        );
    });

    if (pageName === "patients") {
        loadPatients();
    }

    if (pageName === "progress") {
        loadPatients();
    }

    if (pageName === "dashboard" || pageName === "history") {
        load();
    }
}

// Sidebar navigation
document.querySelectorAll("[data-page]").forEach((button) => {
    button.onclick = () => page(button.dataset.page);
});

// Navigation buttons
document.querySelectorAll("[data-goto]").forEach((button) => {
    button.onclick = () => page(button.dataset.goto);
});

/* ========================================
   PATIENT MANAGEMENT
======================================== */

async function loadPatients() {
    try {
        const response = await fetch("/api/patients");
        const patients = await response.json();

        if (!response.ok) {
            throw Error(patients.error || "โหลดข้อมูลผู้เข้ารับการประเมินไม่ได้");
        }

        state.patients = patients;

        renderPatients();
        renderPatientSelectors();

    } catch (error) {
        console.error(error);
        toast(error.message);
    }
}


function renderPatientSelectors() {
    const selector = $("patient-select");
    const progressSelector = $("progress-patient");

    if (!selector || !progressSelector) return;

    const selectedValue = selector.value;
    const progressValue = progressSelector.value;

    selector.innerHTML = `
        <option value="">-- สร้างผู้เข้ารับการประเมินใหม่ --</option>
        ${state.patients.map(patient => `
            <option value="${patient.id}">
                ${esc(patient.patient_code)} - ${esc(patient.patient_name)}
            </option>
        `).join("")}
    `;

    progressSelector.innerHTML = `
        <option value="">-- เลือกผู้เข้ารับการประเมิน --</option>
        ${state.patients.map(patient => `
            <option value="${esc(patient.patient_code)}">
                ${esc(patient.patient_code)} - ${esc(patient.patient_name)}
            </option>
        `).join("")}
    `;

    selector.value = selectedValue;
    progressSelector.value = progressValue;
}

function filterProgressPatients() {
    const search = $("progress-search").value.trim().toLowerCase();
    const select = $("progress-patient");
    const currentValue = select.value;

    const filteredPatients = state.patients.filter((patient) => {
        const name = (patient.patient_name || "").toLowerCase();
        const code = (patient.patient_code || "").toLowerCase();

        return name.includes(search) || code.includes(search);
    });

    select.innerHTML = '<option value="">เลือกผู้ป่วย</option>';

    filteredPatients.forEach((patient) => {
        const option = document.createElement("option");
        option.value = patient.patient_code;
        option.textContent =
            `${patient.patient_name} (${patient.patient_code})`;

        select.appendChild(option);
    });

    if (filteredPatients.some(
        (patient) => patient.patient_code === currentValue
    )) {
        select.value = currentValue;
    }
}

$("progress-search").addEventListener("input", filterProgressPatients);

function renderPatients() {
    const body = $("patient-rows");
    if (!body) return;

    body.innerHTML = state.patients.map(patient => `
        <tr>
            <td>${esc(patient.patient_code)}</td>
            <td>${esc(patient.patient_name)}</td>
            <td>${esc(patient.age ?? "-")}</td>
            <td>${esc(patient.occupation || "-")}</td>
            <td>${esc(patient.assessment_count ?? 0)}</td>
            <td>
                ${patient.latest_assessment
            ? new Date(patient.latest_assessment).toLocaleDateString("th-TH")
            : "-"}
            </td>
            <td>
                <button
                    class="primary"
                    data-progress="${esc(patient.patient_code)}">
                    View
                </button>
            </td>
        </tr>
    `).join("") || `
        <tr><td colspan="7">ยังไม่มีข้อมูลผู้เข้ารับการประเมิน</td></tr>
    `;

    body.querySelectorAll("[data-progress]").forEach(button => {
        button.onclick = () => {
            page("progress");
            $("progress-patient").value = button.dataset.progress;
            loadProgress(button.dataset.progress);
        };
    });
}


$("patient-select").onchange = () => {
    const id = $("patient-select").value;

    if (!id) {
        state.patientId = null;
        $("name").readOnly = false;
        $("age").readOnly = false;
        $("job").readOnly = false;

        $("name").value = "";
        $("age").value = "";
        $("job").value = "";

        return;
    }

    const patient = state.patients.find(
        item => String(item.id) === String(id)
    );

    if (!patient) return;

    state.patientId = patient.id;

    $("name").value = patient.patient_name || "";
    $("age").value = patient.age ?? "";
    $("job").value = patient.occupation || "";

    $("name").readOnly = true;
    $("age").readOnly = true;
    $("job").readOnly = true;

    $("patient-hint").textContent =
        `เลือก ${patient.patient_code} แล้ว ผลประเมินจะถูกบันทึกในประวัติของบุคคลนี้`;
};


$("refresh-patients").onclick = loadPatients;

/* ========================================
   3. ASSESSMENT STEPS
======================================== */

function step(number) {
    [1, 2, 3].forEach((index) => {
        $("step" + index).classList.toggle(
            "hidden",
            index !== number
        );
    });
}

// Step 1: Personal information
$("next1").onclick = async () => {
    const name = $("name").value.trim();

    if (!name) {
        return toast("กรุณากรอกชื่อ");
    }

    // Create a new patient if none is selected
    if (!state.patientId) {
        try {
            const response = await fetch("/api/patients", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    patient_name: name,
                    age: $("age").value || null,
                    occupation: $("job").value.trim()
                })
            });

            const result = await response.json();

            if (!response.ok) {
                throw Error(result.error || "สร้างข้อมูลผู้เข้ารับการประเมินไม่ได้");
            }

            state.patientId = result.patient_id;

            await loadPatients();

            $("patient-select").value = String(state.patientId);

            $("name").readOnly = true;
            $("age").readOnly = true;
            $("job").readOnly = true;

            toast(`สร้างผู้เข้ารับการประเมิน ${result.patient_code} แล้ว`);

        } catch (error) {
            return toast(error.message);
        }
    }

    step(2);
};

$("back1").onclick = () => step(1);

// Step 2: Camera assessment
$("next2").onclick = () => {

    // Check Front View analysis
    const front = state.analysis.front;

    const frontReady =
        front?.available === true &&
        front?.detected === true &&
        Number.isFinite(
            front?.metrics?.shoulder_line_angle_deg
        );

    // Check Side View analysis
    const side = state.analysis.side;

    const sideReady =
        side?.available === true &&
        side?.detected === true &&
        Number.isFinite(
            side?.metrics?.ear_shoulder_alignment_proxy_deg
        );

    // Require both camera views
    if (!frontReady && !sideReady) {
        return toast("กรุณาวิเคราะห์ Front View และ Side View ก่อน");
    }

    if (!frontReady) {
        return toast("กรุณาวิเคราะห์ Front View ก่อน");
    }

    if (!sideReady) {
        return toast("กรุณาวิเคราะห์ Side View ก่อน");
    }

    // Continue to assessment results
    step(3);
    renderMetrics();
};

$("back2").onclick = () => step(2);



/* ========================================
   4. CAMERA & IMAGE ANALYSIS
======================================== */

// Start camera
async function start(view) {
    try {
        // Stop previous stream for this view
        stopCamera(view);

        const stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false
        });

        const video = $(view + "-video");

        state.streams[view] = stream;
        video.srcObject = stream;

        await video.play();

        // Start real-time detection
        state.detectionActive[view] = true;
        detectLoop(view);

        toast("เปิดกล้องและเริ่มตรวจจับแล้ว");

    } catch (error) {
        console.error(error);
        toast("เปิดกล้องไม่ได้ โปรดอนุญาตกล้องและใช้ localhost");
    }
}


// Stop camera and detection
function stopCamera(view) {
    // Stop detection loop
    state.detectionActive[view] = false;

    // Stop camera stream
    const stream = state.streams[view];

    if (stream) {
        stream.getTracks().forEach((track) => {
            track.stop();
        });

        delete state.streams[view];
    }

    // Disconnect video
    const video = $(view + "-video");

    if (video) {
        video.srcObject = null;
    }

    // Clear landmark overlay
    const canvas = $(view + "-canvas");

    if (canvas) {
        const context = canvas.getContext("2d");

        context.clearRect(
            0,
            0,
            canvas.width,
            canvas.height
        );
    }
}



// Wait between detection frames
function delay(milliseconds) {
    return new Promise((resolve) => {
        setTimeout(resolve, milliseconds);
    });
}


// Draw real-time landmarks and skeleton
function drawLandmarks(view, landmarks, backgroundImage = null) {
    const video = $(view + "-video");
    const canvas = $(view + "-canvas");

    if (!video || !canvas) return;

    const context = canvas.getContext("2d");

    // Match canvas dimensions with the available image source
    if (backgroundImage) {
        canvas.width = backgroundImage.naturalWidth;
        canvas.height = backgroundImage.naturalHeight;
    } else if (video.videoWidth > 0 && video.videoHeight > 0) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
    }

    // Clear previous frame
    context.clearRect(
        0,
        0,
        canvas.width,
        canvas.height
    );

    // Draw captured image as background
    if (backgroundImage) {
        context.drawImage(
            backgroundImage,
            0,
            0,
            canvas.width,
            canvas.height
        );
    }

    if (!landmarks || landmarks.length === 0) {
        return;
    }

    // Upper-body skeleton connections
    const connections = [
        [7, 8],    // Left ear - Right ear
        [7, 11],   // Left ear - Left shoulder
        [8, 12],   // Right ear - Right shoulder
        [11, 12],  // Shoulder line
        [11, 13],  // Left shoulder - Left elbow
        [13, 15],  // Left elbow - Left wrist
        [12, 14],  // Right shoulder - Right elbow
        [14, 16],  // Right elbow - Right wrist
        [11, 23],  // Left shoulder - Left hip
        [12, 24],  // Right shoulder - Right hip
        [23, 24]   // Hip line
    ];

    // Draw skeleton lines
    context.lineWidth = 3;
    context.strokeStyle = "#00E676";
    context.lineCap = "round";

    connections.forEach(([startId, endId]) => {
        const start = landmarks[startId];
        const end = landmarks[endId];

        if (
            !start ||
            !end ||
            start.visibility < 0.5 ||
            end.visibility < 0.5
        ) {
            return;
        }

        context.beginPath();

        context.moveTo(
            start.x * canvas.width,
            start.y * canvas.height
        );

        context.lineTo(
            end.x * canvas.width,
            end.y * canvas.height
        );

        context.stroke();
    });

    // Draw landmark points
    landmarks.forEach((point) => {
        if (point.visibility < 0.5) return;

        const x = point.x * canvas.width;
        const y = point.y * canvas.height;

        context.beginPath();
        context.arc(x, y, 5, 0, Math.PI * 2);

        context.fillStyle = "#FF1744";
        context.fill();

        context.lineWidth = 2;
        context.strokeStyle = "#FFFFFF";
        context.stroke();
    });


    // Highlight important FHP landmarks

    let importantLandmarks = [];

    if (view === "front") {

        // Front View: Show both sides
        importantLandmarks = [
            { id: 7, label: "Left Ear", color: "#00E5FF" },
            { id: 8, label: "Right Ear", color: "#00E5FF" },
            { id: 11, label: "Left Shoulder", color: "#FFD740" },
            { id: 12, label: "Right Shoulder", color: "#FFD740" }
        ];

    } else {

        // Side View: Use the same side selected by Python
        const selectedSide =
            state.analysis[view]?.metrics?.selected_side;

        const visibleEar =
            selectedSide === "left"
                ? { id: 7, label: "Left Ear", color: "#00E5FF" }
                : { id: 8, label: "Right Ear", color: "#00E5FF" };

        const visibleShoulder =
            selectedSide === "left"
                ? { id: 11, label: "Left Shoulder", color: "#FFD740" }
                : { id: 12, label: "Right Shoulder", color: "#FFD740" };

        importantLandmarks = [
            visibleEar,
            visibleShoulder
        ];
    }



    importantLandmarks.forEach((item) => {
        const point = landmarks[item.id];

        if (!point || point.visibility < 0.5) {
            return;
        }

        const x = point.x * canvas.width;
        const y = point.y * canvas.height;

        // Draw highlighted landmark
        context.beginPath();
        context.arc(x, y, 9, 0, Math.PI * 2);

        context.fillStyle = item.color;
        context.fill();

        context.lineWidth = 3;
        context.strokeStyle = "#FFFFFF";
        context.stroke();

        // Draw landmark label
        context.font = "bold 15px Arial";
        context.textAlign = "left";
        context.textBaseline = "bottom";

        context.lineWidth = 4;
        context.strokeStyle = "#000000";
        context.strokeText(
            item.label,
            x + 12,
            y - 8
        );

        context.fillStyle = item.color;
        context.fillText(
            item.label,
            x + 12,
            y - 8
        );

        // Display normalized coordinates
        const coordinateText =
            `X: ${point.x.toFixed(3)} Y: ${point.y.toFixed(3)}`;

        context.font = "12px Arial";
        context.fillStyle = "#FFFFFF";
        context.strokeStyle = "#000000";
        context.lineWidth = 3;

        context.strokeText(
            coordinateText,
            x + 12,
            y + 8
        );

        context.fillText(
            coordinateText,
            x + 12,
            y + 8
        );
    });
}


// Real-time landmark detection loop
async function detectLoop(view) {
    const video = $(view + "-video");

    // Reuse a canvas for sending camera frames
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");

    while (state.detectionActive[view]) {

        if (video.readyState >= 2) {

            // Resize frame to reduce processing load
            const scale = Math.min(
                1,
                640 / video.videoWidth
            );

            canvas.width = Math.round(
                video.videoWidth * scale
            );

            canvas.height = Math.round(
                video.videoHeight * scale
            );

            context.drawImage(
                video,
                0,
                0,
                canvas.width,
                canvas.height
            );

            const image = canvas.toDataURL(
                "image/jpeg",
                0.65
            );

            try {
                const response = await fetch("/api/landmarks", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        view,
                        image
                    })
                });

                const result = await response.json();

                if (!response.ok) {
                    throw Error(result.error);
                }

                // Store latest detection result
                state.landmarks[view] = result.detected
                    ? result.landmarks
                    : [];

                drawLandmarks(
                    view,
                    state.landmarks[view]
                );

            } catch (error) {
                console.error(
                    "Landmark detection error:",
                    error
                );

                state.landmarks[view] = [];
            }
        }

        // Approximately 5 detection requests per second
        await delay(200);
    }
}



// Capture image and send to Flask API
async function capture(view) {
    const video = $(view + "-video");

    // Check whether the camera is ready
    if (!video.srcObject || video.readyState < 2) {
        return toast("กรุณาเปิดกล้องก่อน");
    }

    // Capture image from video
    const canvas = document.createElement("canvas");

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    canvas.getContext("2d").drawImage(
        video,
        0,
        0
    );

    const image = canvas.toDataURL("image/jpeg", 0.88);

    try {
        const response = await fetch("/api/analyze", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                view,
                image
            })
        });

        const result = await response.json();

        if (!response.ok) {
            throw Error(result.error);
        }

        state.images[view] = result.image;
        state.analysis[view] = result;

        // Update combined score and overall status
        update();

        // Show captured image after stopping the camera
        video.poster = image;

        // Display analysis result
        $(view + "-result").textContent =
            result.message +
            "\n" +
            (
                result.detected
                    ? result.landmarks.length + " landmarks detected"
                    : "No landmarks"
            ) +
            "\n" +
            JSON.stringify(result.metrics, null, 2);

        toast("วิเคราะห์ภาพเสร็จแล้ว");

        // Stop camera and clear landmark overlay
        stopCamera(view);

    } catch (error) {
        toast(error.message);
    }
}

// Camera buttons
document.querySelectorAll("[data-start]").forEach((button) => {
    button.onclick = () => start(button.dataset.start);
});


// Capture buttons
document.querySelectorAll("[data-capture]").forEach((button) => {
    button.onclick = () => capture(button.dataset.capture);
});

/* ========================================
   5. SYMPTOM SELECTION
======================================== */
// Keep pain level within the valid range of 0-10
function validatePainLevel() {
    const input = $("pain");

    if (input.value === "") {
        return;
    }

    let value = Number(input.value);

    if (!Number.isFinite(value)) {
        input.value = 0;
        return;
    }

    // Restrict values to integers between 0 and 10
    value = Math.round(value);
    value = Math.max(0, Math.min(10, value));

    input.value = value;
}

function selected(name) {
    return [
        ...document.querySelectorAll(
            `input[name="${name}"]:checked`
        )
    ].map((input) => input.value);
}

/* ========================================
   5.1 AUTOMATIC RISK SCORE
======================================== */

// Calculate questionnaire-based risk score
function calculateRiskScore() {
    const pain = Math.max(
        0,
        Math.min(10, Number($("pain").value) || 0)
    );

    const frequencyScores = {
        "ไม่มี": 0,
        "นานๆ ครั้ง": 7,
        "บ่อย": 14,
        "เป็นประจำ": 20
    };

    const frequencyScore =
        frequencyScores[$("freq").value] ?? 0;

    const areaScore = Math.min(
        selected("symptom_area").length * 3,
        15
    );

    const typeScore = Math.min(
        selected("symptom_type").length * 3,
        15
    );

    const hours = Math.max(
        0,
        Number($("hours").value) || 0
    );

    let hoursScore = 0;

    if (hours > 10) {
        hoursScore = 25;
    } else if (hours > 8) {
        hoursScore = 19;
    } else if (hours > 6) {
        hoursScore = 13;
    } else if (hours > 4) {
        hoursScore = 6;
    }

    const painScore = (pain / 10) * 25;

    const totalScore = Math.round(
        painScore +
        frequencyScore +
        areaScore +
        typeScore +
        hoursScore
    );

    return {
        pain_score: Math.round(painScore),
        frequency_score: frequencyScore,
        area_score: areaScore,
        type_score: typeScore,
        hours_score: hoursScore,
        total_score: Math.min(100, totalScore)
    };
}

/* ========================================
   5.2 AUTOMATIC RISK CLASSIFICATION
======================================== */

// Convert risk score into a risk status
function classifyRiskScore(score) {
    if (score >= 60) {
        return "Danger";
    }

    if (score >= 30) {
        return "Warning";
    }

    return "Normal";
}

/* ========================================
   5.3 COMBINED RISK SCORE
======================================== */

// Calculate the combined score from questionnaire and image analysis
function calculateCombinedScore() {
    // Questionnaire contributes 60% of the total score
    const questionnaire = calculateRiskScore();

    const questionnaireScore =
        questionnaire.total_score * 0.60;

    // Get Front View analysis
    const frontAnalysis = state.analysis.front;
    const frontAngle =
        frontAnalysis?.metrics?.shoulder_line_angle_deg;

    // Get Side View analysis
    const sideAnalysis = state.analysis.side;
    const rawSideAngle =
        sideAnalysis?.metrics?.ear_shoulder_alignment_proxy_deg;

    const sideAngle = Number.isFinite(rawSideAngle)
        ? Math.abs(rawSideAngle)
        : rawSideAngle;

    // Check whether both image analyses are available
    const frontReady =
        frontAnalysis?.available === true &&
        frontAnalysis?.detected === true &&
        Number.isFinite(frontAngle);

    const sideReady =
        sideAnalysis?.available === true &&
        sideAnalysis?.detected === true &&
        Number.isFinite(sideAngle);

    // Do not calculate the final score if image data is incomplete
    if (!frontReady || !sideReady) {
        return {
            questionnaire_score: questionnaire.total_score,
            questionnaire_weighted: Math.round(questionnaireScore),
            front_score: null,
            side_score: null,
            total_score: null,
            status: "Incomplete"
        };
    }


    // Calculate Front View score
    const frontTilt = Math.abs(frontAngle);

    let frontScore = 0;

    if (frontTilt >= 10.5) {
        frontScore = 20;
    } else if (frontTilt >= 4) {
        frontScore = 10;
    }

    // Calculate Side View score
    let sideScore = 0;

    if (sideAngle >= 41.1) {
        sideScore = 20;
    } else if (sideAngle >= 19.6) {
        sideScore = 10;
    }

    // Calculate the final combined score
    const totalScore = Math.round(
        questionnaireScore + frontScore + sideScore
    );

    return {
        questionnaire_score: questionnaire.total_score,
        questionnaire_weighted: Math.round(questionnaireScore),
        front_score: frontScore,
        side_score: sideScore,
        total_score: Math.min(100, totalScore),
        status: classifyRiskScore(totalScore)
    };
}

/* ========================================
   6. RECOMMENDATIONS
======================================== */

function makeRecommendations() {
    const areas = selected("symptom_area");
    const types = selected("symptom_type");

    const risk = status(
        $("fs").value,
        $("ss").value
    );

    const items = [];

    // No symptom area selected
    if (!areas.length) {
        items.push(
            "ยังไม่ได้ระบุบริเวณที่มีอาการ หากไม่มีอาการให้ติดตามพฤติกรรมการทำงานและปรับท่านั่งให้เหมาะสม"
        );
    }

    // Recommendations by body area
    const advice = {
        "คอ": "พักสายตาและเปลี่ยนอิริยาบถเป็นระยะ จัดจอให้อยู่ระดับสายตา และขยับคอช้า ๆ ในช่วงที่ไม่เจ็บ",

        "บ่า": "ผ่อนคลายไหล่ ไม่ยกไหล่ค้างขณะใช้เมาส์หรือพิมพ์งาน และพักเปลี่ยนอิริยาบถ",

        "ไหล่ซ้าย": "หลีกเลี่ยงการเอื้อมหรือยกไหล่ค้างนาน ๆ และสลับท่าทำงาน",

        "ไหล่ขวา": "หลีกเลี่ยงการเอื้อมหรือยกไหล่ค้างนาน ๆ และสลับท่าทำงาน",

        "หลังส่วนบน": "นั่งพิงพนักโดยให้หลังได้รับการรองรับ ปรับจอและอุปกรณ์ให้อยู่ใกล้ตัว และลุกเปลี่ยนท่าบ่อย ๆ",

        "แขน": "วางแขนให้ได้รับการรองรับ ลดการเกร็ง และพักจากงานซ้ำ ๆ",

        "ข้อศอก": "จัดตำแหน่งเมาส์และคีย์บอร์ดให้ข้อศอกอยู่ใกล้ลำตัว ไม่เหยียดหรือพับค้าง",

        "ข้อมือและมือ": "วางข้อมือในแนวตรง ลดการกดหรือบิดข้อมือ และพักมือจากการพิมพ์หรือจับเมาส์"
    };

    areas.forEach((area) => {
        if (advice[area] && !items.includes(advice[area])) {
            items.push(advice[area]);
        }
    });

    // Recommendations by symptom type
    if (types.includes("ตึงหรือเกร็ง")) {
        items.push(
            "ลองขยับยืดเหยียดเบา ๆ ในช่วงที่ไม่เจ็บ หยุดทันทีหากทำแล้วปวดเพิ่ม"
        );
    }

    if (
        types.includes("เมื่อยล้า") ||
        Number($("hours").value) >= 6
    ) {
        items.push(
            "กำหนดช่วงพักสั้น ๆ ระหว่างวัน เช่น ลุกเดินหรือเปลี่ยนอิริยาบถทุก 30–60 นาทีตามความเหมาะสม"
        );
    }

    if (
        types.includes("ชา/เสียวซ่า") ||
        types.includes("อ่อนแรง")
    ) {
        items.push(
            "หากมีอาการชาหรืออ่อนแรง โดยเฉพาะอาการที่เกิดซ้ำ ต่อเนื่อง หรือแย่ลง ควรเข้ารับการประเมินจากบุคลากรทางการแพทย์"
        );
    }

    // Recommendations by pain level and screening result
    if (Number($("pain").value) >= 7 || risk === "Danger") {
        items.push(
            "ผลคัดกรองอยู่ในระดับที่ควรใส่ใจมากขึ้น ควรลดกิจกรรมที่กระตุ้นอาการและปรึกษาบุคลากรทางการแพทย์เพื่อประเมินเพิ่มเติม"
        );

    } else if (risk === "Warning") {
        items.push(
            "ควรติดตามอาการและผลประเมินครั้งถัดไป พร้อมปรับสภาพแวดล้อมและท่าทางการทำงาน"
        );

    } else {
        items.push(
            "รักษาพฤติกรรมการทำงานที่เหมาะสมและประเมินซ้ำหากเริ่มมีอาการ"
        );
    }

    // Remove duplicate recommendations
    return [...new Set(items)];
}

/* ========================================
   6.5 RENDER COMBINED SCORE
======================================== */

// Display the combined risk score
function renderCombinedScore() {
    const result = calculateCombinedScore();

    // Display questionnaire contribution
    $("questionnaire-score").textContent =
        `${result.questionnaire_weighted} / 60`;

    // Display Front View contribution
    $("front-score").textContent =
        result.front_score === null
            ? "--"
            : `${result.front_score} / 20`;

    // Display Side View contribution
    $("side-score").textContent =
        result.side_score === null
            ? "--"
            : `${result.side_score} / 20`;

    // Display final combined score
    $("combined-score-value").textContent =
        result.total_score === null
            ? "--"
            : result.total_score;

    // Display assessment status
    $("combined-status").textContent = result.status;

    $("combined-status").className =
        `combined-status ${result.status.toLowerCase()}`;
}

/* ========================================
   7. ASSESSMENT METRICS & STATUS
======================================== */

// Display analysis metrics and recommendations 
function renderMetrics() {
    renderCombinedScore();
    const frontMetrics = state.analysis.front?.metrics || {};
    const sideMetrics = state.analysis.side?.metrics || {};

    const frontAngle = frontMetrics.shoulder_line_angle_deg;
    const sideAngle = sideMetrics.ear_shoulder_alignment_proxy_deg;

    const frontCard = `
        <div class="metric-card">
            <h4>Front View</h4>

            <p>
                <strong>Shoulder Line Angle</strong>
            </p>

            <p>
                ${frontAngle !== undefined
            ? `${frontAngle}°`
            : "ยังไม่มีข้อมูล"
        }
            </p>

            <p>
                ${esc(frontMetrics.description || "")}
            </p>
        </div>
    `;

    const sideCard = `
        <div class="metric-card">
            <h4>Side View</h4>

            <p>
                <strong>Ear–Shoulder Alignment Proxy</strong>
            </p>

            <p>
                ${sideAngle !== undefined
            ? `${sideAngle}°`
            : "ยังไม่มีข้อมูล"
        }
            </p>

            <p>
                Ear Visibility:
                ${sideMetrics.selected_ear_visibility !== undefined
            ? (sideMetrics.selected_ear_visibility * 100).toFixed(2) + "%"
            : "ยังไม่มีข้อมูล"
        }
            </p>

            <p>
                Shoulder Visibility:
                ${sideMetrics.selected_shoulder_visibility !== undefined
            ? (sideMetrics.selected_shoulder_visibility * 100).toFixed(2) + "%"
            : "ยังไม่มีข้อมูล"
        }
            </p>

            <p>
                ${esc(sideMetrics.description || "")}
            </p>
        </div>
    `;

    $("metrics").innerHTML = frontCard + sideCard;

    // RECOMMENDATIONS
    const list = $("recommendations");

    list.innerHTML = makeRecommendations()
        .map((item) => `<li>${esc(item)}</li>`)
        .join("");
}



// Update overall screening result
function update() {
    const result = calculateCombinedScore().status;

    const element = $("overall");

    element.textContent = result;
    element.className = "overall";

    if (result === "Normal") {
        element.classList.add("normal");
    } else if (result === "Warning") {
        element.classList.add("warning");
    } else if (result === "Danger") {
        element.classList.add("danger");
    } else {
        element.classList.add("incomplete");
    }

    if (!$("step3").classList.contains("hidden")) {
        renderMetrics();
    }
}


// Status change events
$("fs").onchange = update;
$("ss").onchange = update;

// Symptom selection events
document.querySelectorAll(
    'input[name="symptom_area"], input[name="symptom_type"]'
).forEach((input) => {
    input.onchange = () => {
        if (!$("step3").classList.contains("hidden")) {
            renderMetrics();
        }
    };
});

// Pain level input validation
$("pain").addEventListener("input", () => {
    validatePainLevel();

    if (!$("step3").classList.contains("hidden")) {
        renderMetrics();
    }
});

// Pain and working-hour events
["freq", "hours"].forEach((id) => {
    $(id).onchange = () => {
        if (!$("step3").classList.contains("hidden")) {
            renderMetrics();
        }
    };
});


/* ========================================
   8. SAVE ASSESSMENT
======================================== */

$("save").onclick = async () => {
    const combined = calculateCombinedScore();

    // Require complete Front and Side View analysis
    if (combined.status === "Incomplete") {
        toast("กรุณาวิเคราะห์ Front View และ Side View ให้ครบก่อนบันทึก");
        return;
    }

    const assessment = {
        patient_id: state.patientId,
        patient_name: $("name").value,

        age: $("age").value || null,
        occupation: $("job").value,
        sitting_hours: $("hours").value || null,

        symptom_areas: selected("symptom_area"),
        symptom_types: selected("symptom_type"),

        recommendations: makeRecommendations(),

        questionnaire_score: combined.questionnaire_score,
        front_score: combined.front_score,
        side_score: combined.side_score,
        combined_score: combined.total_score,

        pain_level: $("pain").value,
        symptom_frequency: $("freq").value,

        front_status: $("fs").value,
        side_status: $("ss").value,

        front_image: state.images.front || null,
        side_image: state.images.side || null,

        front_metrics: state.analysis.front?.metrics || {},
        side_metrics: state.analysis.side?.metrics || {}
    };

    try {
        const response = await fetch("/api/assessments", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(assessment)
        });

        const result = await response.json();

        if (!response.ok) {
            throw Error(result.error);
        }

        // Stop all cameras and detection loops
        ["front", "side"].forEach((view) => {
            stopCamera(view);
        });

        toast(
            "บันทึกแล้ว " +
            result.code +
            " · " +
            result.overall_status
        );

        resetAssessment();
        page("assessment");

    } catch (error) {
        toast(error.message);
    }
};

/* ========================================
   8.1 RESET ASSESSMENT
======================================== */

// Reset assessment data after successful save
function resetAssessment() {

    state.patientId = null;

    $("patient-select").value = "";

    $("name").readOnly = false;
    $("age").readOnly = false;
    $("job").readOnly = false;

    $("patient-hint").textContent =
        "เลือกบุคคลเดิมเพื่อบันทึกประวัติต่อเนื่อง หรือกรอกข้อมูลด้านล่างเพื่อสร้างบุคคลใหม่";

    // Stop cameras and detection loops
    ["front", "side"].forEach((view) => {
        stopCamera(view);

        const video = $(view + "-video");

        if (video) {
            video.pause();
            video.srcObject = null;
            video.removeAttribute("poster");

            // Reset result text
            const result = $(view + "-result");

            if (result) {
                result.textContent = "ยังไม่มีภาพ";
            }

            // Clear canvas
            const canvas = $(view + "-canvas");

            if (canvas) {
                const ctx = canvas.getContext("2d");
                ctx.clearRect(0, 0, canvas.width, canvas.height);
            }
        }
    });

    // Clear previous assessment data
    state.images = {};
    state.analysis = {};
    state.landmarks = {};
    state.detectionActive = {};

    // Reset personal information
    $("name").value = "";
    $("age").value = "";
    $("job").value = "";

    // Reset Front and Side status
    $("fs").selectedIndex = 0;
    $("ss").selectedIndex = 0;

    // Reset questionnaire inputs
    $("pain").value = 0;
    $("freq").selectedIndex = 0;
    $("hours").value = 0;

    // Reset symptom selections
    document.querySelectorAll(
        'input[name="symptom_area"], input[name="symptom_type"]'
    ).forEach((input) => {
        input.checked = false;
    });

    // Reset assessment image previews if available
    ["front", "side"].forEach((view) => {
        const preview = $(view + "-preview");

        if (preview) {
            preview.src = "";
            preview.classList.add("hidden");
        }
    });

    // Clear displayed metrics and recommendations
    $("metrics").innerHTML = `
    <div class="metric-card">
        <h4>Front View</h4>
        <p>ยังไม่มีข้อมูลการประเมิน</p>
    </div>
    <div class="metric-card">
        <h4>Side View</h4>
        <p>ยังไม่มีข้อมูลการประเมิน</p>
    </div>
`;

    $("recommendations").innerHTML = `
    <li>กรอกข้อมูลและประเมินให้ครบเพื่อแสดงคำแนะนำ</li>
`;

    // Reset score display
    $("questionnaire-score").textContent = "--";
    $("front-score").textContent = "--";
    $("side-score").textContent = "--";
    $("combined-score-value").textContent = "--";
    $("combined-status").textContent = "Incomplete";
    $("overall").textContent = "Normal";
    // Reset assessment steps
    step(1);
}

/* ========================================
   8.5 ASSESSMENT DETAIL
======================================== */

// Format values for display
function detailValue(value, suffix = "") {
    if (value === null || value === undefined || value === "") {
        return "-";
    }

    return `${esc(value)}${suffix}`;
}


// Display an assessment image
function renderDetailImage(imageId, emptyId, imageUrl) {
    const image = $(imageId);
    const emptyMessage = $(emptyId);

    if (imageUrl) {
        image.src = imageUrl;
        image.classList.remove("hidden");
        emptyMessage.classList.add("hidden");
    } else {
        image.removeAttribute("src");
        image.classList.add("hidden");
        emptyMessage.classList.remove("hidden");
    }
}


// Display analysis metrics
function renderDetailMetrics(assessment) {
    const front = assessment.front_metrics || {};
    const side = assessment.side_metrics || {};

    const frontCard = `
        <div class="metric-card">
            <h4>Front View</h4>

            <p><strong>Shoulder Line Angle</strong></p>
            <p>${detailValue(front.shoulder_line_angle_deg, "°")}</p>

            <p>${detailValue(front.description)}</p>
        </div>
    `;

    const sideCard = `
        <div class="metric-card">
            <h4>Side View</h4>

            <p><strong>Ear–Shoulder Alignment Proxy</strong></p>
            <p>${detailValue(side.ear_shoulder_alignment_proxy_deg, "°")}</p>

            <p>
                Ear Visibility:
                ${side.selected_ear_visibility !== undefined
            ? (Number(side.selected_ear_visibility) * 100).toFixed(2) + "%"
            : "-"
        }
            </p>

            <p>
                Shoulder Visibility:
                ${side.selected_shoulder_visibility !== undefined
            ? (Number(side.selected_shoulder_visibility) * 100).toFixed(2) + "%"
            : "-"
        }
            </p>

            <p>${detailValue(side.description)}</p>
        </div>
    `;

    $("detail-metrics").innerHTML = frontCard + sideCard;
}


// Load and display assessment details
async function openDetail(code) {
    try {
        toast("กำลังโหลดรายละเอียด...");

        const response = await fetch(
            `/api/assessments/${encodeURIComponent(code)}`
        );

        const assessment = await response.json();

        if (!response.ok) {
            throw Error(assessment.error || "ไม่สามารถโหลดข้อมูลได้");
        }

        // Assessment identification
        $("detail-code").textContent = assessment.code || "-";
        $("detail-name").textContent = assessment.patient_name || "-";
        $("detail-date").textContent = assessment.created_at
            ? new Date(assessment.created_at).toLocaleString("th-TH")
            : "-";

        // Overall assessment status
        const statusElement = $("detail-status");
        const overallStatus = assessment.overall_status || "-";

        statusElement.textContent = overallStatus;
        statusElement.className = "overall";

        if (["Normal", "Warning", "Danger"].includes(overallStatus)) {
            statusElement.classList.add(overallStatus.toLowerCase());
        }

        // Score summary
        $("detail-combined").textContent =
            detailValue(assessment.combined_score);

        $("detail-questionnaire").textContent =
            detailValue(assessment.questionnaire_score);

        $("detail-front-score").textContent =
            detailValue(assessment.front_score);

        $("detail-side-score").textContent =
            detailValue(assessment.side_score);

        // Personal information
        $("detail-patient-name").textContent =
            assessment.patient_name || "-";

        $("detail-age").textContent =
            detailValue(assessment.age);

        $("detail-occupation").textContent =
            assessment.occupation || "-";

        $("detail-hours").textContent =
            detailValue(assessment.sitting_hours, " ชั่วโมง");

        $("detail-pain").textContent =
            detailValue(assessment.pain_level) + " / 10";

        $("detail-frequency").textContent =
            assessment.symptom_frequency || "-";

        // Symptom information
        $("detail-areas").textContent =
            Array.isArray(assessment.symptom_areas)
                ? assessment.symptom_areas.join(", ") || "-"
                : "-";

        $("detail-types").textContent =
            Array.isArray(assessment.symptom_types)
                ? assessment.symptom_types.join(", ") || "-"
                : "-";

        // Assessment images
        renderDetailImage(
            "detail-front-image",
            "detail-front-no-image",
            assessment.front_image_url
        );

        renderDetailImage(
            "detail-side-image",
            "detail-side-no-image",
            assessment.side_image_url
        );

        // Analysis metrics
        renderDetailMetrics(assessment);

        // Recommendations
        const recommendations = Array.isArray(assessment.recommendations)
            ? assessment.recommendations
            : [];

        $("detail-recommendations").innerHTML =
            recommendations.length
                ? recommendations.map((item) => `<li>${esc(item)}</li>`).join("")
                : "<li>ไม่มีข้อมูลคำแนะนำ</li>";

        // Open detail page
        page("detail");

    } catch (error) {
        console.error("Assessment detail error:", error);
        toast(error.message);
    }
}


// Return to History
$("back-history").onclick = () => {
    page("history");
};

/* ========================================
   9. HISTORY & DASHBOARD
======================================== */

async function load() {
    const response = await fetch("/api/assessments");
    const rows = await response.json();

    // Total assessments
    $("total").textContent = rows.length;

    // Count each screening status
    ["Normal", "Warning", "Danger"].forEach((result) => {
        const count = rows.filter(
            (item) => item.overall_status === result
        ).length;

        $(result.toLowerCase()).textContent = count;
    });

    // Generate assessment table
    const html = rows.map((item) => `
        <tr data-code="${esc(item.code)}" class="clickable-row">
            <td>${esc(item.code)}</td>
            <td>${esc(item.patient_name)}</td>
            <td>${new Date(item.created_at).toLocaleString("th-TH")}</td>
            <td class="${item.overall_status === "Danger"
            ? "red"
            : item.overall_status === "Warning"
                ? "amber"
                : "green"
        }">
                ${item.overall_status}
            </td>
        </tr>
    `).join("") || `
        <tr>
            <td colspan="4">ยังไม่มีข้อมูล</td>
        </tr>
    `;

    $("recent").innerHTML = html;
    $("historyrows").innerHTML = html;

    // Make history rows clickable
    $("historyrows").querySelectorAll("tr[data-code]").forEach((row) => {
        row.addEventListener("click", () => {
            openDetail(row.dataset.code);
        });
    });

    filter();
}

// Search assessment history
function filter() {
    const query = $("search").value.toLowerCase();

    [...$("historyrows").rows].forEach((row) => {
        row.classList.toggle(
            "hidden",
            !row.textContent.toLowerCase().includes(query)
        );
    });
}

$("search").oninput = filter;

/* ========================================
   PROGRESS DASHBOARD
======================================== */

$("progress-patient").onchange = () => {
    const code = $("progress-patient").value;

    if (code) {
        loadProgress(code);
    }
};


async function loadProgress(patientCode) {
    try {
        const response = await fetch(
            `/api/patients/${encodeURIComponent(patientCode)}`
        );

        const result = await response.json();

        if (!response.ok) {
            throw Error(result.error || "โหลด Progress ไม่สำเร็จ");
        }

        const rows = result.assessments || [];

        $("progress-count").textContent = rows.length;

        if (!rows.length) {
            $("progress-latest").textContent = "-";
            $("progress-first").textContent = "-";
            $("progress-change").textContent = "-";
            $("progress-rows").innerHTML =
                `<tr><td colspan="4">ยังไม่มีประวัติการประเมิน</td></tr>`;

            if (state.progressChart) {
                state.progressChart.destroy();
                state.progressChart = null;
            }

            return;
        }

        const firstScore = Number(rows[0].combined_score);
        const latestScore = Number(rows[rows.length - 1].combined_score);

        $("progress-first").textContent =
            Number.isFinite(firstScore) ? firstScore : "-";

        $("progress-latest").textContent =
            Number.isFinite(latestScore) ? latestScore : "-";

        const change = latestScore - firstScore;

        $("progress-change").textContent =
            Number.isFinite(change)
                ? `${change > 0 ? "+" : ""}${change}`
                : "-";

        $("progress-rows").innerHTML = rows.map(item => `
            <tr>
                <td>${new Date(item.created_at).toLocaleDateString("th-TH")}</td>
                <td>${esc(item.code)}</td>
                <td>${esc(item.combined_score ?? "-")}</td>
                <td>${esc(item.overall_status)}</td>
            </tr>
        `).join("");

        const canvas = $("progress-chart");

        if (state.progressChart) {
            state.progressChart.destroy();
        }

        state.progressChart = new Chart(canvas, {
            type: "line",
            data: {
                labels: rows.map(item =>
                    new Date(item.created_at).toLocaleDateString("th-TH")
                ),
                datasets: [{
                    label: "Combined Score",
                    data: rows.map(item => {
                        const value = Number(item.combined_score);
                        return Number.isFinite(value) ? value : null;
                    }),
                    borderColor: "#087f8c",
                    backgroundColor: "rgba(8,127,140,0.12)",
                    borderWidth: 3,
                    pointRadius: 5,
                    pointBackgroundColor: "#087f8c",
                    tension: 0.25,
                    spanGaps: false
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: true,
                scales: {
                    y: {
                        min: 0,
                        max: 100,
                        title: {
                            display: true,
                            text: "Score"
                        }
                    },
                    x: {
                        title: {
                            display: true,
                            text: "Assessment Date"
                        }
                    }
                }
            }
        });

    } catch (error) {
        console.error(error);
        toast(error.message);
    }
}

/* ========================================
   10. INITIALIZATION
======================================== */

// Initialize assessment status colors
update();

// Open dashboard when the application starts
page("dashboard");