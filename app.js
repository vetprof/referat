
(() => {
    "use strict";

    const $ = id => document.getElementById(id);
    const KEY = "samdvmchbu_referat_v1";

    const today = () => new Date().toISOString().slice(0, 10);

    let data = JSON.parse(localStorage.getItem(KEY) || "null");

    if (!data) {
        data = {
            students: [],
            registrations: [],
            password: "admin12345",
            nextNumber: 1
        };
    }

    // MA'LUMOTLARNI SAQLASH
    function save() {
        localStorage.setItem(KEY, JSON.stringify(data));
        updateStats();
        renderRegistrations();
    }

    // XAVFSIZ MATN
    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    // XABAR CHIQARISH
    function notify(message) {
        const toast = $("toast");
        if (!toast) {
            alert(message);
            return;
        }

        toast.textContent = message;
        toast.classList.add("show");

        setTimeout(() => {
            toast.classList.remove("show");
        }, 3500);
    }

    // STATISTIKA
    function updateStats() {
        $("statTotal").textContent = data.registrations.length;

        $("statToday").textContent =
            data.registrations.filter(x => x.date === today()).length;

        $("statStudents").textContent = data.students.length;

        $("adminStudentCount").textContent =
            data.students.length + " ta talaba";
    }

    // GURUHLARNI YANGILASH
    function refreshGroups() {
        const course = $("courseSelect").value;
        const groupSelect = $("groupSelect");
        const studentSelect = $("studentSelect");

        groupSelect.innerHTML =
            '<option value="">Guruhni tanlang</option>';

        studentSelect.innerHTML =
            '<option value="">Avval guruhni tanlang</option>';

        studentSelect.disabled = true;

        if (!course) {
            groupSelect.disabled = true;
            return;
        }

        const groups = [...new Set(
            data.students
                .filter(s => String(s.course) === course)
                .map(s => s.group)
        )].sort();

        groups.forEach(group => {
            const option = document.createElement("option");
            option.value = group;
            option.textContent = group;
            groupSelect.appendChild(option);
        });

        groupSelect.disabled = groups.length === 0;
    }

    // TALABALARNI YANGILASH
    function refreshStudents() {
        const course = $("courseSelect").value;
        const group = $("groupSelect").value;
        const select = $("studentSelect");

        select.innerHTML =
            '<option value="">Talabani tanlang</option>';

        const students = data.students.filter(s =>
            String(s.course) === course &&
            s.group === group
        );

        students.forEach(student => {
            const option = document.createElement("option");
            option.value = student.id;
            option.textContent = student.name;
            select.appendChild(option);
        });

        select.disabled = students.length === 0;
    }

    $("courseSelect").addEventListener("change", refreshGroups);
    $("groupSelect").addEventListener("change", refreshStudents);

    // REFERAT RO'YXATDAN O'TKAZISH
    $("registrationForm").addEventListener("submit", event => {
        event.preventDefault();

        const student = data.students.find(
            s => s.id === $("studentSelect").value
        );

        if (!student) {
            $("formMessage").textContent =
                "Talaba ma’lumotini tanlang.";
            $("formMessage").className = "message error";
            return;
        }

        const number = String(data.nextNumber).padStart(5, "0");

        const registration = {
            id: crypto.randomUUID(),
            number: "REF-" + new Date().getFullYear() + "-" + number,
            studentId: student.id,
            student: student.name,
            course: student.course,
            group: student.group,
            topic: $("topicInput").value.trim(),
            teacher: $("teacherInput").value.trim(),
            date: today()
        };

        data.registrations.unshift(registration);
        data.nextNumber++;

        save();

        $("registrationForm").reset();
        refreshGroups();

        $("formMessage").textContent =
            "Muvaffaqiyatli ro‘yxatdan o‘tdi! Raqam: " +
            registration.number;

        $("formMessage").className = "message";

        notify("Referat muvaffaqiyatli ro‘yxatga olindi.");
    });

    // UMUMIY REYESTR
    function renderRegistrations() {
        const body = $("registrationsBody");
        const search = $("searchInput").value.toLowerCase();
        const course = $("filterCourse").value;

        const rows = data.registrations.filter(r => {
            const text = [
                r.number, r.student, r.group,
                r.topic, r.teacher
            ].join(" ").toLowerCase();

            return text.includes(search) &&
                (!course || String(r.course) === course);
        });

        if (!rows.length) {
            body.innerHTML =
                '<tr><td colspan="7" class="empty">Registratsiyalar topilmadi.</td></tr>';
        } else {
            body.innerHTML = rows.map((r, index) => `
                <tr>
                    <td>${index + 1}</td>
                    <td><b>${escapeHTML(r.number)}</b></td>
                    <td>${escapeHTML(r.student)}</td>
                    <td>${escapeHTML(r.course)}-bosqich / ${escapeHTML(r.group)}</td>
                    <td>${escapeHTML(r.topic)}</td>
                    <td>${escapeHTML(r.teacher)}</td>
                    <td>${escapeHTML(r.date)}</td>
                </tr>
            `).join("");
        }

        $("resultCount").textContent = rows.length + " ta yozuv";
    }

    $("searchInput").addEventListener("input", renderRegistrations);
    $("filterCourse").addEventListener("change", renderRegistrations);

    // ADMIN PANELINI OCHISH
    $("adminOpenBtn").addEventListener("click", () => {
        $("adminModal").classList.remove("hidden");
    });

    $("adminCloseBtn").addEventListener("click", () => {
        $("adminModal").classList.add("hidden");
    });

    $("adminModal").addEventListener("click", event => {
        if (event.target === $("adminModal")) {
            $("adminModal").classList.add("hidden");
        }
    });

    // ADMIN KIRISH
    $("loginForm").addEventListener("submit", event => {
        event.preventDefault();

        if (
            $("adminLogin").value === "admin" &&
            $("adminPassword").value === data.password
        ) {
            $("loginView").classList.add("hidden");
            $("adminView").classList.remove("hidden");
            renderAdmin();
            notify("Admin paneliga xush kelibsiz.");
        } else {
            $("loginMessage").textContent =
                "Login yoki parol noto‘g‘ri.";
            $("loginMessage").className = "message error";
        }
    });

    // ADMIN PANELIDAN CHIQISH
    $("logoutBtn").addEventListener("click", () => {
        $("adminView").classList.add("hidden");
        $("loginView").classList.remove("hidden");
        $("adminPassword").value = "";
    });

    // ADMIN BO'LIMLARI
    document.querySelectorAll(".tab").forEach(button => {
        button.addEventListener("click", () => {
            document.querySelectorAll(".tab").forEach(b =>
                b.classList.remove("active")
            );

            document.querySelectorAll(".tab-content").forEach(tab =>
                tab.classList.add("hidden")
            );

            button.classList.add("active");
            $(button.dataset.tab).classList.remove("hidden");
        });
    });

    function renderAdmin() {
        renderStudents();
        renderAdminRecords();
        updateStats();
    }

    // TALABALAR RO'YXATI
    function renderStudents() {
        const body = $("adminStudentsBody");

        if (!data.students.length) {
            body.innerHTML =
                '<tr><td colspan="4" class="empty">Talabalar bazasi bo‘sh.</td></tr>';
            return;
        }

        body.innerHTML = data.students.map(s => `
            <tr>
                <td>${escapeHTML(s.course)}-bosqich</td>
                <td>${escapeHTML(s.group)}</td>
                <td>${escapeHTML(s.name)}</td>
                <td>
                    <div class="row-actions">
                        <button data-edit="${escapeHTML(s.id)}">Tahrirlash</button>
                        <button class="danger" data-delete="${escapeHTML(s.id)}">O‘chirish</button>
                    </div>
                </td>
            </tr>
        `).join("");

        body.querySelectorAll("[data-edit]").forEach(button => {
            button.addEventListener("click", () => {
                editStudent(button.dataset.edit);
            });
        });

        body.querySelectorAll("[data-delete]").forEach(button => {
            button.addEventListener("click", () => {
                deleteStudent(button.dataset.delete);
            });
        });
    }

    // TALABA QO'SHISH
    $("studentForm").addEventListener("submit", event => {
        event.preventDefault();

        const editId = $("studentEditId").value;

        const student = {
            id: editId || crypto.randomUUID(),
            course: $("adminCourse").value,
            group: $("adminGroup").value.trim(),
            name: $("adminStudentName").value.trim()
        };

        if (editId) {
            const index = data.students.findIndex(s => s.id === editId);
            if (index !== -1) data.students[index] = student;
        } else {
            const exists = data.students.some(s =>
                String(s.course) === student.course &&
                s.group.toLowerCase() === student.group.toLowerCase() &&
                s.name.toLowerCase() === student.name.toLowerCase()
            );

            if (exists) {
                notify("Bu talaba bazada mavjud.");
                return;
            }

            data.students.push(student);
        }

        save();
        renderAdmin();
        resetStudentForm();
        refreshGroups();
        notify("Talaba ma’lumoti saqlandi.");
    });

    // TALABANI TAHRIRLASH
    function editStudent(id) {
        const student = data.students.find(s => s.id === id);
        if (!student) return;

        $("studentEditId").value = student.id;
        $("adminCourse").value = student.course;
        $("adminGroup").value = student.group;
        $("adminStudentName").value = student.name;

        $("saveStudentBtn").textContent = "Saqlash";
        $("cancelStudentEdit").classList.remove("hidden");
    }

    function resetStudentForm() {
        $("studentForm").reset();
        $("studentEditId").value = "";
        $("saveStudentBtn").textContent = "Talabani qo‘shish";
        $("cancelStudentEdit").classList.add("hidden");
    }

    $("cancelStudentEdit").addEventListener("click", resetStudentForm);

    // TALABANI O'CHIRISH
    function deleteStudent(id) {
        if (!confirm("Talabani o‘chirishni tasdiqlaysizmi?")) return;

        data.students = data.students.filter(s => s.id !== id);
        save();
        renderAdmin();
        refreshGroups();
        notify("Talaba o‘chirildi.");
    }

    // ADMIN REGISTRATSIYALARI
    function renderAdminRecords() {
        const body = $("adminRecordsBody");

        if (!data.registrations.length) {
            body.innerHTML =
                '<tr><td colspan="6" class="empty">Registratsiyalar mavjud emas.</td></tr>';
            return;
        }

        body.innerHTML = data.registrations.map(r => `
            <tr>
                <td>${escapeHTML(r.number)}</td>
                <td>${escapeHTML(r.student)}</td>
                <td>${escapeHTML(r.topic)}</td>
                <td>${escapeHTML(r.teacher)}</td>
                <td>${escapeHTML(r.date)}</td>
                <td>
                    <div class="row-actions">
                        <button data-record-edit="${escapeHTML(r.id)}">Tahrirlash</button>
                        <button class="danger" data-record-delete="${escapeHTML(r.id)}">O‘chirish</button>
                    </div>
                </td>
            </tr>
        `).join("");

        body.querySelectorAll("[data-record-edit]").forEach(button => {
            button.addEventListener("click", () => {
                editRecord(button.dataset.recordEdit);
            });
        });

        body.querySelectorAll("[data-record-delete]").forEach(button => {
            button.addEventListener("click", () => {
                deleteRecord(button.dataset.recordDelete);
            });
        });
    }

    // REGISTRATSIYANI TAHRIRLASH
    function editRecord(id) {
        const record = data.registrations.find(r => r.id === id);
        if (!record) return;

        const topic = prompt("Referat mavzusi:", record.topic);
        if (topic === null) return;

        const teacher = prompt("Ilmiy rahbar:", record.teacher);
        if (teacher === null) return;

        if (!topic.trim() || !teacher.trim()) {
            notify("Maydonlar bo‘sh bo‘lmasligi kerak.");
            return;
        }

        record.topic = topic.trim();
        record.teacher = teacher.trim();

        save();
        renderAdminRecords();
        notify("Registratsiya yangilandi.");
    }

    // REGISTRATSIYANI O'CHIRISH
    function deleteRecord(id) {
        if (!confirm("Registratsiyani o‘chirishni tasdiqlaysizmi?")) return;

        data.registrations = data.registrations.filter(r => r.id !== id);

        save();
        renderAdminRecords();
        notify("Registratsiya o‘chirildi.");
    }

    // CSV EKSPORT
    function downloadCSV(filename, rows) {
        const content = "\uFEFF" + rows.map(row =>
            row.map(value =>
                '"' + String(value ?? "").replace(/"/g, '""') + '"'
            ).join(";")
        ).join("\n");

        const blob = new Blob([content], {
            type: "text/csv;charset=utf-8;"
        });

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = filename;
        link.click();

        URL.revokeObjectURL(url);
    }

    // TALABALAR EKSPORTI
    $("exportStudentsBtn").addEventListener("click", () => {
        downloadCSV("talabalar.csv", [
            ["course", "group", "name"],
            ...data.students.map(s => [s.course, s.group, s.name])
        ]);
    });

    // REGISTRATSIYALAR EKSPORTI
    $("exportRecordsBtn").addEventListener("click", () => {
        downloadCSV("registratsiyalar.csv", [
            ["raqam", "talaba", "bosqich", "guruh", "mavzu", "rahbar", "sana"],
            ...data.registrations.map(r => [
                r.number, r.student, r.course,
                r.group, r.topic, r.teacher, r.date
            ])
        ]);
    });

    // EXCEL KUTUBXONASINI YUKLASH
    async function loadXLSX() {
        if (window.XLSX) return window.XLSX;

        return new Promise((resolve, reject) => {
            const script = document.createElement("script");

            script.src =
                "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js";

            script.onload = () => {
                if (window.XLSX) {
                    resolve(window.XLSX);
                } else {
                    reject(new Error("Excel kutubxonasi topilmadi."));
                }
            };

            script.onerror = () => {
                reject(new Error("Excel kutubxonasini yuklab bo‘lmadi."));
            };

            document.head.appendChild(script);
        });
    }

    // USTUN NOMLARINI ANIQLASH
    function normalizeHeader(value) {
        return String(value ?? "")
            .toLowerCase()
            .replace(/[.\s_-]/g, "")
            .trim();
    }

    // EXCEL VA CSV IMPORT
    $("importStudentsFile").accept = ".xlsx,.xls,.csv";

    $("importStudentsFile").addEventListener("change", async event => {
        const file = event.target.files[0];
        if (!file) return;

        try {
            notify("Fayl o‘qilmoqda...");

            const XLSX = await loadXLSX();
            const buffer = await file.arrayBuffer();

            const workbook = XLSX.read(buffer, {
                type: "array"
            });

            const sheet = workbook.Sheets[workbook.SheetNames[0]];

            const rows = XLSX.utils.sheet_to_json(sheet, {
                header: 1,
                defval: ""
            });

            if (rows.length < 2) {
                notify("Excel faylida talabalar topilmadi.");
                return;
            }

            const headers = rows[0].map(normalizeHeader);

            const findColumn = aliases =>
                headers.findIndex(header => aliases.includes(header));

            const nameIndex = findColumn([
                "fish", "fio", "ismfamiliya",
                "talaba", "name", "talabaningfio"
            ]);

            const groupIndex = findColumn([
                "guruh", "group", "guruhraqami"
            ]);

            const courseIndex = findColumn([
                "bosqich", "kurs", "course"
            ]);

            if (
                nameIndex === -1 ||
                groupIndex === -1 ||
                courseIndex === -1
            ) {
                notify(
                    "Ustunlar aniqlanmadi. F.I.Sh., Guruh va Bosqich ustunlari kerak."
                );
                return;
            }

            let added = 0;
            let duplicate = 0;
            let invalid = 0;

            rows.slice(1).forEach(row => {
                const name = String(row[nameIndex] ?? "").trim();
                const group = String(row[groupIndex] ?? "").trim();

                const rawCourse = String(
                    row[courseIndex] ?? ""
                ).trim();

                const courseMatch = rawCourse.match(/[1-5]/);
                const course = courseMatch ? courseMatch[0] : "";

                if (
                    !name ||
                    !group ||
                    !["1", "2", "3", "4", "5"].includes(course)
                ) {
                    invalid++;
                    return;
                }

                const exists = data.students.some(s =>
                    String(s.course) === course &&
                    String(s.group).toLowerCase() === group.toLowerCase() &&
                    String(s.name).toLowerCase() === name.toLowerCase()
                );

                if (exists) {
                    duplicate++;
                    return;
                }

                data.students.push({
                    id: crypto.randomUUID(),
                    course,
                    group,
                    name
                });

                added++;
            });

            save();
            renderAdmin();
            refreshGroups();

            notify(
                added + " ta talaba qo‘shildi. " +
                duplicate + " ta takroriy. " +
                invalid + " ta noto‘g‘ri qator."
            );

        } catch (error) {
            console.error(error);
            notify(
                "Faylni o‘qishda xatolik. Internet aloqasini tekshiring."
            );
        }

        event.target.value = "";
    });

    // ADMIN PAROLINI ALMASHTIRISH
    $("passwordForm").addEventListener("submit", event => {
        event.preventDefault();

        if ($("currentAdminPassword").value !== data.password) {
            $("passwordMessage").textContent = "Joriy parol noto‘g‘ri.";
            $("passwordMessage").className = "message error";
            return;
        }

        if ($("newAdminPassword").value !== $("repeatAdminPassword").value) {
            $("passwordMessage").textContent = "Yangi parollar mos emas.";
            $("passwordMessage").className = "message error";
            return;
        }

        data.password = $("newAdminPassword").value;
        save();

        $("passwordForm").reset();
        $("passwordMessage").textContent =
            "Parol muvaffaqiyatli almashtirildi.";
        $("passwordMessage").className = "message";
    });

    // SAYT ISHGA TUSHISHI
    renderRegistrations();
    updateStats();

})();
