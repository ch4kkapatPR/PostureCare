/* =========================================================
   POSTURECARE — UI ENHANCEMENTS
   File: static/js/ui.js

   ไฟล์นี้ "เพิ่ม" ส่วนแสดงผลให้ UI ใหม่เท่านั้น
   - ไม่แก้ฟังก์ชันหรือ state ใน app.js
   - อ่านข้อมูลจาก /api/assessments เท่านั้น (ไม่เขียนข้อมูล)
   - ถ้าลบไฟล์นี้ แอปยังทำงานได้ครบเหมือนเดิม
   ========================================================= */

(function () {
    "use strict";

    const el = (id) => document.getElementById(id);

    /* ---------------------------------------------
       1. ชื่อหน้าไทย + คำอธิบายบนแบนเนอร์
       อ่านจาก #title ที่ app.js ตั้งให้ แล้วแปลงเป็นภาษาไทย
    --------------------------------------------- */

    const PAGES = {
        "Dashboard": {
            key: "dashboard",
            th: "ภาพรวมการคัดกรอง",
            desc: "ติดตามผลการประเมินและความเสี่ยงของผู้รับบริการในที่เดียว"
        },
        "New Assessment": {
            key: "assessment",
            th: "แบบประเมินใหม่",
            desc: "กรอกข้อมูลอาการ ถ่ายภาพด้านหน้าและด้านข้าง แล้วสรุปผลการคัดกรอง"
        },
        "Patients": {
            key: "patients",
            th: "ผู้รับการประเมิน",
            desc: "รายชื่อผู้รับการประเมินและจำนวนครั้งที่เข้ารับการประเมิน"
        },
        "Progress": {
            key: "progress",
            th: "ความคืบหน้า",
            desc: "ติดตามคะแนนความเสี่ยงของแต่ละบุคคลตามช่วงเวลา"
        },
        "History": {
            key: "history",
            th: "ประวัติการประเมิน",
            desc: "ค้นหาและเปิดดูผลการประเมินย้อนหลังทั้งหมด"
        },
        "Assessment Detail": {
            key: "detail",
            th: "รายละเอียดการประเมิน",
            desc: "ผลคะแนน ภาพจากการประเมิน และคำแนะนำของการประเมินครั้งนี้"
        }
    };

    function syncHeader() {
        const title = el("title");
        if (!title) return;

        const info = PAGES[title.textContent.trim()];
        const header = title.closest("header");

        if (header) {
            header.dataset.page = info ? info.key : "";
        }

        if (info) {
            el("page-title-th").textContent = info.th;
            el("page-desc").textContent = info.desc;
        } else {
            el("page-title-th").textContent = title.textContent;
            el("page-desc").textContent = "";
        }
    }

    /* ---------------------------------------------
       2. DASHBOARD: ข้อความใต้การ์ด, กราฟแนวโน้ม, โดนัท
    --------------------------------------------- */

    const STATUS = ["Normal", "Warning", "Danger"];
    const TH_MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
        "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

    let rows = [];

    async function fetchRows() {
        try {
            const response = await fetch("/api/assessments");
            if (!response.ok) return;
            rows = await response.json();
            renderDashboard();
        } catch (error) {
            console.error("ui.js:", error);
        }
    }

    function count(status) {
        return rows.filter((row) => row.overall_status === status).length;
    }

    function percent(part, total) {
        return total ? ((part / total) * 100).toFixed(1) + "%" : "0%";
    }

    function renderNotes() {
        const now = new Date();
        const total = rows.length;

        const thisMonth = rows.filter((row) => {
            const d = new Date(row.created_at);
            return d.getFullYear() === now.getFullYear()
                && d.getMonth() === now.getMonth();
        }).length;

        const notes = {
            "note-total": `+${thisMonth} เดือนนี้`,
            "note-normal": `${percent(count("Normal"), total)} ของทั้งหมด`,
            "note-warning": `${percent(count("Warning"), total)} ของทั้งหมด`,
            "note-danger": `${count("Danger")} รายการต้องติดตาม`
        };

        Object.entries(notes).forEach(([id, text]) => {
            if (el(id)) el(id).textContent = text;
        });
    }

    function niceMax(value) {
        if (value <= 4) return 4;
        const step = Math.pow(10, Math.floor(Math.log10(value)));
        const nice = [1, 2, 2.5, 5, 10].map((m) => m * step).find((n) => n * 4 >= value);
        return (nice || step * 10) * 4;
    }

    function renderTrend() {
        const chart = el("trend-chart");
        if (!chart) return;

        const months = Number(el("trend-range")?.value || 6);
        const now = new Date();

        // สร้างช่องเดือนย้อนหลัง
        const buckets = [];
        for (let i = months - 1; i >= 0; i--) {
            const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
            buckets.push({
                y: d.getFullYear(),
                m: d.getMonth(),
                label: TH_MONTHS[d.getMonth()],
                Normal: 0,
                Warning: 0,
                Danger: 0
            });
        }

        rows.forEach((row) => {
            const d = new Date(row.created_at);
            const bucket = buckets.find((b) => b.y === d.getFullYear() && b.m === d.getMonth());
            if (bucket && STATUS.includes(row.overall_status)) {
                bucket[row.overall_status] += 1;
            }
        });

        const peak = Math.max(0, ...buckets.flatMap((b) => STATUS.map((s) => b[s])));
        const max = niceMax(peak);
        const ticks = [4, 3, 2, 1, 0].map((n) => Math.round((max / 4) * n));

        el("trend-sub").textContent = `จำนวนการประเมินใน ${months} เดือนล่าสุด`;

        chart.innerHTML = `
            <div class="tc-axis">
                ${ticks.map((t) => `<span>${t}</span>`).join("")}
            </div>
            <div class="tc-plot">
                <div class="tc-grid">${ticks.map(() => "<i></i>").join("")}</div>
                <div class="tc-cols">
                    ${buckets.map((b) => `
                        <div class="tc-col">
                            <div class="tc-bars">
                                ${STATUS.map((s) => `
                                    <b class="bar-${s.toLowerCase()}"
                                       style="height:${(b[s] / max) * 100}%"
                                       title="${b.label} · ${s}: ${b[s]}"></b>
                                `).join("")}
                            </div>
                            <span>${b.label}</span>
                        </div>
                    `).join("")}
                </div>
            </div>
        `;
    }

    function renderDonut() {
        const donut = el("risk-donut");
        if (!donut) return;

        const total = rows.length;
        const n = count("Normal");
        const w = count("Warning");
        const d = count("Danger");

        el("risk-total").textContent = total;
        el("risk-normal").textContent = n;
        el("risk-warning").textContent = w;
        el("risk-danger").textContent = d;

        if (!total) {
            donut.style.setProperty("--donut", "conic-gradient(rgba(255,255,255,0.12) 0 100%)");
            return;
        }

        const a = (n / total) * 100;
        const b = a + (w / total) * 100;

        donut.style.setProperty(
            "--donut",
            `conic-gradient(var(--c-normal) 0 ${a}%, var(--c-warning) ${a}% ${b}%, var(--c-danger) ${b}% 100%)`
        );
    }

    function renderDashboard() {
        renderNotes();
        renderTrend();
        renderDonut();
    }

    /* ---------------------------------------------
       3. INIT
    --------------------------------------------- */

    function init() {
        syncHeader();

        // app.js เปลี่ยน #title ทุกครั้งที่เปลี่ยนหน้า
        const title = el("title");
        if (title) {
            new MutationObserver(syncHeader).observe(title, {
                childList: true,
                characterData: true,
                subtree: true
            });
        }

        // app.js เรนเดอร์ตาราง #recent ใหม่หลัง load() → ดึงข้อมูลกราฟใหม่ตาม
        const recent = el("recent");
        if (recent) {
            new MutationObserver(fetchRows).observe(recent, { childList: true });
        }

        el("trend-range")?.addEventListener("change", renderTrend);

        fetchRows();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }
})();
