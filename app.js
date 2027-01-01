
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

    function save() {
        localStorage.setItem(KEY, JSON.stringify(data));
        updateStats();
        renderRegistrations();
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    function notify(message) {
        const toast = $("toast");
        toast.textContent = message;
        toast.classList.add("show");

        setTimeout(() => {
            toast.classList.remove("show");
        }, 2500);
    }

    function updateStats() {
        $("statTotal").textContent = data.registrations.length;

        $("statToday").textContent =
            data.registrations.filter(x => x.date === today()).length;

        $("statStudents").textContent = data.students.length;

        $("adminStudentCount").textContent =
            data.students.length + " ta talaba";
    }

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

    $("logoutBtn").addEventListener("click", () => {
        $("adminView").classList.add("hidden");
        $("loginView").classList.remove("hidden");
        $("adminPassword").value = "";
    });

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
                        <button data-edit="${s.id}">Tahrirlash</button>
                        <button class="danger" data-delete="${s.id}">O‘chirish</button>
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

    function deleteStudent(id) {
        if (!confirm("Talabani o‘chirishni tasdiqlaysizmi?")) return;

        data.students = data.students.filter(s => s.id !== id);
        save();
        renderAdmin();
        refreshGroups();
        notify("Talaba o‘chirildi.");
    }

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
                        <button data-record-edit="${r.id}">Tahrirlash</button>
                        <button class="danger" data-record-delete="${r.id}">O‘chirish</button>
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

    function deleteRecord(id) {
        if (!confirm("Registratsiyani o‘chirishni tasdiqlaysizmi?")) return;

        data.registrations = data.registrations.filter(r => r.id !== id);

        save();
        renderAdminRecords();
        notify("Registratsiya o‘chirildi.");
    }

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

    $("exportStudentsBtn").addEventListener("click", () => {
        downloadCSV("talabalar.csv", [
            ["course", "group", "name"],
            ...data.students.map(s => [s.course, s.group, s.name])
        ]);
    });

    $("exportRecordsBtn").addEventListener("click", () => {
        downloadCSV("registratsiyalar.csv", [
            ["raqam", "talaba", "bosqich", "guruh", "mavzu", "rahbar", "sana"],
            ...data.registrations.map(r => [
                r.number, r.student, r.course,
                r.group, r.topic, r.teacher, r.date
            ])
        ]);
    });

    $("importStudentsFile").addEventListener("change", async event => {
        const file = event.target.files[0];
        if (!file) return;

        const text = (await file.text()).replace(/^\uFEFF/, "");
        const lines = text.split(/\r?\n/).filter(Boolean);

        let added = 0;

        lines.forEach((line, index) => {
            if (index === 0 && /course|bosqich/i.test(line)) return;

            const parts = line.split(/[,;]/).map(x =>
                x.trim().replace(/^"|"$/g, "")
            );

            if (parts.length < 3) return;

            const [course, group, name] = parts;

            if (!["1", "2", "3", "4", "5"].includes(course)) return;
            if (!group || !name) return;

            const exists = data.students.some(s =>
                String(s.course) === course &&
                s.group === group &&
                s.name.toLowerCase() === name.toLowerCase()
            );

            if (!exists) {
                data.students.push({
                    id: crypto.randomUUID(),
                    course,
                    group,
                    name
                });
                added++;
            }
        });

        save();
        renderAdmin();
        refreshGroups();

        notify(added + " ta talaba yuklandi.");
        event.target.value = "";
    });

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
        $("passwordMessage").textContent = "Parol muvaffaqiyatli almashtirildi.";
        $("passwordMessage").className = "message";
    });

    renderRegistrations();
    updateStats();

})();
