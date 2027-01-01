
(() => {
    "use strict";

    // 1. FIREBASE SOZLAMALARI
    const firebaseConfig = {
        apiKey: "AIzaSyDxTxk-Rsn7RHdn5G2dm5QdVI6gU1qAAfQ",
        authDomain: "referat-vetprof.firebaseapp.com",
        databaseURL: "https://referat-vetprof-default-rtdb.firebaseio.com",
        projectId: "referat-vetprof",
        storageBucket: "referat-vetprof.firebasestorage.app",
        messagingSenderId: "457520525754",
        appId: "1:457520525754:web:09033d53369f6daf53ed83",
        measurementId: "G-7SL2PT8EQM"
    };

    const ADMIN_UID = "iyqc27l7XMdl4LpkWG2qPv7Tmy32";

    if (!firebase.apps.length) {
        firebase.initializeApp(firebaseConfig);
    }

    const auth = firebase.auth();
    const db = firebase.database();

    const $ = id => document.getElementById(id);

    let students = [];
    let registrations = [];
    let currentUser = null;
    let isAdmin = false;
    let listenersStarted = false;

    // 2. YORDAMCHI FUNKSIYALAR

    const escapeHTML = value =>
        String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);

    function notify(message, type = "success") {
        const box = document.createElement("div");
        box.textContent = message;

        Object.assign(box.style, {
            position: "fixed",
            right: "20px",
            bottom: "20px",
            zIndex: "99999",
            padding: "14px 20px",
            borderRadius: "10px",
            color: "#fff",
            background: type === "error" ? "#dc3545" : "#198754",
            boxShadow: "0 5px 20px #0002",
            maxWidth: "90%"
        });

        document.body.appendChild(box);
        setTimeout(() => box.remove(), 3500);
    }

    function today() {
        const d = new Date();
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        return `${year}-${month}-${day}`;
    }

    function makeId() {
        return db.ref("students").push().key;
    }

    // 3. FIREBASE MA'LUMOTLARINI YUKLASH

    function startDatabaseListeners() {
        if (listenersStarted) return;
        listenersStarted = true;

        db.ref("students").on("value", snapshot => {
            const value = snapshot.val() || {};

            students = Object.entries(value).map(([id, item]) => ({
                id,
                ...item
            }));

            students.sort((a, b) =>
                String(a.name || "").localeCompare(String(b.name || ""), "uz")
            );

            loadRegistrationForm();
            renderStudents();
            updateStats();
        }, error => {
            console.error(error);
            notify("Talabalar ma'lumotini yuklashda xatolik!", "error");
        });

        db.ref("registrations").on("value", snapshot => {
            const value = snapshot.val() || {};

            registrations = Object.entries(value).map(([id, item]) => ({
                id,
                ...item
            }));

            registrations.sort((a, b) =>
                String(b.date || "").localeCompare(String(a.date || "")) ||
                String(b.number || "").localeCompare(String(a.number || ""))
            );

            renderRegistrations();
            updateStats();
        }, error => {
            console.error(error);
            notify("Referatlar ro‘yxatini yuklashda xatolik!", "error");
        });
    }

    // 4. STATISTIKA

    function updateStats() {
        if ($("statTotal")) {
            $("statTotal").textContent = registrations.length;
        }

        if ($("statToday")) {
            $("statToday").textContent =
                registrations.filter(x => x.date === today()).length;
        }

        if ($("statStudents")) {
            const unique = new Set(
                registrations.map(x => x.studentId)
            );
            $("statStudents").textContent = unique.size;
        }
    }

    // 5. TALABALAR TANLOVINI YUKLASH

    function loadRegistrationForm() {
        const courseSelect = $("courseSelect");
        const groupSelect = $("groupSelect");
        const studentSelect = $("studentSelect");

        if (!courseSelect || !groupSelect || !studentSelect) return;

        const selectedCourse = courseSelect.value;
        const selectedGroup = groupSelect.value;

        const courses = [...new Set(
            students.map(s => String(s.course))
        )].sort();

        courseSelect.innerHTML =
            '<option value="">Bosqichni tanlang</option>' +
            courses.map(c =>
                `<option value="${escapeHTML(c)}">${escapeHTML(c)}-bosqich</option>`
            ).join("");

        if (courses.includes(selectedCourse)) {
            courseSelect.value = selectedCourse;
        }

        loadGroups();
        if (groupsExist(selectedGroup)) {
            groupSelect.value = selectedGroup;
        }

        loadStudentOptions();
    }

    function groupsExist(group) {
        return students.some(s =>
            String(s.group) === String(group) &&
            String(s.course) === String($("courseSelect")?.value)
        );
    }

    function loadGroups() {
        const course = $("courseSelect")?.value;
        const groupSelect = $("groupSelect");

        if (!groupSelect) return;

        const groups = [...new Set(
            students
                .filter(s => String(s.course) === String(course))
                .map(s => String(s.group))
        )].sort();

        groupSelect.innerHTML =
            '<option value="">Guruhni tanlang</option>' +
            groups.map(g =>
                `<option value="${escapeHTML(g)}">${escapeHTML(g)}</option>`
            ).join("");

        loadStudentOptions();
    }

    function loadStudentOptions() {
        const course = $("courseSelect")?.value;
        const group = $("groupSelect")?.value;
        const studentSelect = $("studentSelect");

        if (!studentSelect) return;

        const list = students.filter(s =>
            String(s.course) === String(course) &&
            String(s.group) === String(group)
        );

        studentSelect.innerHTML =
            '<option value="">Talabani tanlang</option>' +
            list.map(s =>
                `<option value="${escapeHTML(s.id)}">${escapeHTML(s.name)}</option>`
            ).join("");
    }

    $("courseSelect")?.addEventListener("change", loadGroups);
    $("groupSelect")?.addEventListener("change", loadStudentOptions);

    // 6. REFERAT TOPSHIRISH

    $("registrationForm")?.addEventListener("submit", async event => {
        event.preventDefault();

        const studentId = $("studentSelect")?.value;
        const topic = $("topicInput")?.value.trim();
        const teacher = $("teacherInput")?.value.trim();

        const student = students.find(s => s.id === studentId);

        if (!student) {
            notify("Talabani tanlang!", "error");
            return;
        }

        if (!topic || !teacher) {
            notify("Barcha maydonlarni to‘ldiring!", "error");
            return;
        }

        const button = event.submitter;
        if (button) button.disabled = true;

        try {
            if (!auth.currentUser) {
                throw new Error("Firebase foydalanuvchisi aniqlanmadi.");
            }

            // Raqamni bir vaqtda bir nechta foydalanuvchi olganda
            // takrorlanmasligi uchun Firebase transaction ishlatiladi.
            const counterRef = db.ref("meta/nextNumber");

            const result = await counterRef.transaction(current => {
                const number = Number(current);
                return Number.isFinite(number) && number >= 1
                    ? number + 1
                    : 2;
            });

            if (!result.committed) {
                throw new Error("Referat raqamini ajratib bo‘lmadi.");
            }

            const number = Number(result.snapshot.val()) - 1;
            const year = new Date().getFullYear();

            const record = {
                number: `REF-${year}-${String(number).padStart(5, "0")}`,
                studentId: student.id,
                student: student.name,
                course: student.course,
                group: student.group,
                topic,
                teacher,
                date: today()
            };

            const newRef = db.ref("registrations").push();
            await newRef.set(record);

            $("registrationForm").reset();
            loadRegistrationForm();

            notify("Referat muvaffaqiyatli ro‘yxatga olindi!");

        } catch (error) {
            console.error(error);
            notify("Xatolik: " + error.message, "error");
        } finally {
            if (button) button.disabled = false;
        }
    });

    // 7. REFERATLAR JADVALI

    function renderRegistrations() {
        const body = $("registrationsBody");
        if (!body) return;

        const search = ($("searchInput")?.value || "").toLowerCase();
        const courseFilter = $("filterCourse")?.value || "";

        const list = registrations.filter(r => {
            const text = [
                r.number, r.student, r.group,
                r.topic, r.teacher
            ].join(" ").toLowerCase();

            return text.includes(search) &&
                (!courseFilter || String(r.course) === String(courseFilter));
        });

        body.innerHTML = list.length
            ? list.map((r, index) => `
                <tr>
                    <td>${index + 1}</td>
                    <td>${escapeHTML(r.number)}</td>
                    <td>${escapeHTML(r.student)}</td>
                    <td>${escapeHTML(r.course)}-bosqich</td>
                    <td>${escapeHTML(r.group)}</td>
                    <td>${escapeHTML(r.topic)}</td>
                    <td>${escapeHTML(r.teacher)}</td>
                    <td>${escapeHTML(r.date)}</td>
                </tr>
            `).join("")
            : '<tr><td colspan="8">Hozircha ma’lumot mavjud emas</td></tr>';

        if ($("resultCount")) {
            $("resultCount").textContent = list.length;
        }

        renderAdminRegistrations();
    }

    $("searchInput")?.addEventListener("input", renderRegistrations);
    $("filterCourse")?.addEventListener("change", renderRegistrations);

    // 8. ADMIN PANELINI OCHISH VA YOPISH

    function showAdminView(loggedIn) {
        if ($("loginView")) {
            $("loginView").style.display = loggedIn ? "none" : "";
        }

        if ($("adminView")) {
            $("adminView").style.display = loggedIn ? "" : "none";
        }
    }

    $("adminOpenBtn")?.addEventListener("click", () => {
        if ($("adminModal")) {
            $("adminModal").classList.add("active");
            $("adminModal").style.display = "flex";
        }

        showAdminView(isAdmin);
    });

    $("adminModal")?.addEventListener("click", event => {
        if (event.target === $("adminModal")) {
            $("adminModal").classList.remove("active");
            $("adminModal").style.display = "none";
        }
    });

    // 9. ADMINISTRATOR ORQALI KIRISH

    $("loginForm")?.addEventListener("submit", async event => {
        event.preventDefault();

        const email = $("adminLogin")?.value.trim();
        const password = $("adminPassword")?.value;

        const message = $("loginMessage");

        try {
            const credential =
                await auth.signInWithEmailAndPassword(email, password);

            if (credential.user.uid !== ADMIN_UID) {
                await auth.signOut();
                throw new Error("Bu hisob administrator sifatida ruxsat etilmagan.");
            }

            if (message) message.textContent = "";
            notify("Administrator paneliga xush kelibsiz!");

        } catch (error) {
            console.error(error);
            if (message) {
                message.textContent = "Email yoki parol noto‘g‘ri!";
            }
        }
    });

    $("logoutBtn")?.addEventListener("click", async () => {
        try {
            await auth.signOut();
            notify("Tizimdan chiqdingiz.");
        } catch (error) {
            notify(error.message, "error");
        }
    });

    // 10. ADMIN HOLATINI TEKSHIRISH

    auth.onAuthStateChanged(async user => {
        currentUser = user;
        isAdmin = !!user && !user.isAnonymous && user.uid === ADMIN_UID;

        showAdminView(isAdmin);

        if (isAdmin) {
            if ($("adminModal")) {
                $("adminModal").classList.add("active");
                $("adminModal").style.display = "flex";
            }
        }

        if (!user) {
            try {
                await auth.signInAnonymously();
            } catch (error) {
                console.error(error);
                notify("Saytga ulanishda xatolik. Firebase sozlamalarini tekshiring.", "error");
            }
            return;
        }

        startDatabaseListeners();
    });

    // 11. ADMIN TALABALAR JADVALI

    function renderStudents() {
        const body = $("adminStudentsBody");
        if (!body) return;

        if ($("adminStudentCount")) {
            $("adminStudentCount").textContent = students.length;
        }

        body.innerHTML = students.length
            ? students.map((s, index) => `
                <tr>
                    <td>${index + 1}</td>
                    <td>${escapeHTML(s.course)}</td>
                    <td>${escapeHTML(s.group)}</td>
                    <td>${escapeHTML(s.name)}</td>
                    <td>
                        <button type="button" data-edit-student="${escapeHTML(s.id)}">Tahrirlash</button>
                        <button type="button" data-delete-student="${escapeHTML(s.id)}">O‘chirish</button>
                    </td>
                </tr>
            `).join("")
            : '<tr><td colspan="5">Talabalar mavjud emas</td></tr>';
    }

    // 12. TALABA QO‘SHISH VA TAHRIRLASH

    $("studentForm")?.addEventListener("submit", async event => {
        event.preventDefault();

        if (!isAdmin) return notify("Ruxsat yo‘q!", "error");

        const id = $("studentEditId")?.value;
        const course = $("adminCourse")?.value.trim();
        const group = $("adminGroup")?.value.trim();
        const name = $("adminStudentName")?.value.trim();

        if (!course || !group || !name) {
            return notify("Barcha maydonlarni to‘ldiring!", "error");
        }

        try {
            const student = { course, group, name };

            if (id) {
                await db.ref("students/" + id).update(student);
                notify("Talaba ma’lumoti yangilandi.");
            } else {
                const newRef = db.ref("students").push();
                await newRef.set(student);
                notify("Talaba qo‘shildi.");
            }

            $("studentForm").reset();
            if ($("studentEditId")) $("studentEditId").value = "";
            if ($("saveStudentBtn")) $("saveStudentBtn").textContent = "Saqlash";
        } catch (error) {
            notify(error.message, "error");
        }
    });

    $("adminStudentsBody")?.addEventListener("click", async event => {
        const editButton = event.target.closest("[data-edit-student]");
        const deleteButton = event.target.closest("[data-delete-student]");

        if (editButton) {
            const student = students.find(s =>
                s.id === editButton.dataset.editStudent
            );

            if (!student) return;

            $("studentEditId").value = student.id;
            $("adminCourse").value = student.course;
            $("adminGroup").value = student.group;
            $("adminStudentName").value = student.name;

            if ($("saveStudentBtn")) {
                $("saveStudentBtn").textContent = "O‘zgarishni saqlash";
            }
        }

        if (deleteButton) {
            if (!confirm("Ushbu talabani o‘chirmoqchimisiz?")) return;

            try {
                await db.ref("students/" + deleteButton.dataset.deleteStudent).remove();
                notify("Talaba o‘chirildi.");
            } catch (error) {
                notify(error.message, "error");
            }
        }
    });

    $("cancelStudentEdit")?.addEventListener("click", () => {
        $("studentForm")?.reset();
        if ($("studentEditId")) $("studentEditId").value = "";
        if ($("saveStudentBtn")) $("saveStudentBtn").textContent = "Saqlash";
    });

    // 13. ADMIN REFERATLAR JADVALI

    function renderAdminRegistrations() {
        const body = $("adminRecordsBody");
        if (!body) return;

        body.innerHTML = registrations.length
            ? registrations.map((r, index) => `
                <tr>
                    <td>${index + 1}</td>
                    <td>${escapeHTML(r.number)}</td>
                    <td>${escapeHTML(r.student)}</td>
                    <td>${escapeHTML(r.course)}</td>
                    <td>${escapeHTML(r.group)}</td>
                    <td>${escapeHTML(r.topic)}</td>
                    <td>${escapeHTML(r.teacher)}</td>
                    <td>${escapeHTML(r.date)}</td>
                    <td>
                        <button type="button" data-delete-record="${escapeHTML(r.id)}">O‘chirish</button>
                    </td>
                </tr>
            `).join("")
            : '<tr><td colspan="9">Referatlar mavjud emas</td></tr>';
    }

    $("adminRecordsBody")?.addEventListener("click", async event => {
        const button = event.target.closest("[data-delete-record]");
        if (!button || !isAdmin) return;

        if (!confirm("Ushbu referat yozuvini o‘chirmoqchimisiz?")) return;

        try {
            await db.ref("registrations/" + button.dataset.deleteRecord).remove();
            notify("Referat yozuvi o‘chirildi.");
        } catch (error) {
            notify(error.message, "error");
        }
    });

    // 14. EXCEL VA CSV EKSPORT

    function exportCSV() {
        const rows = [
            ["Raqam", "Talaba", "Bosqich", "Guruh", "Mavzu", "O‘qituvchi", "Sana"],
            ...registrations.map(r => [
                r.number, r.student, r.course, r.group,
                r.topic, r.teacher, r.date
            ])
        ];

        const csv = "\uFEFF" + rows.map(row =>
            row.map(value =>
                `"${String(value ?? "").replace(/"/g, '""')}"`
            ).join(";")
        ).join("\n");

        const blob = new Blob([csv], {
            type: "text/csv;charset=utf-8;"
        });

        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "referatlar.csv";
        a.click();
        URL.revokeObjectURL(url);
    }

    // 15. EXCEL / CSV IMPORT

    async function loadSheetJS() {
        if (window.XLSX) return;

        await new Promise((resolve, reject) => {
            const script = document.createElement("script");
            script.src =
                "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js";
            script.onload = resolve;
            script.onerror = reject;
            document.head.appendChild(script);
        });
    }

    $("importStudentsFile")?.addEventListener("change", async event => {
        const file = event.target.files?.[0];
        if (!file) return;

        if (!isAdmin) {
            notify("Faqat administrator fayl yuklay oladi!", "error");
            event.target.value = "";
            return;
        }

        try {
            await loadSheetJS();

            const buffer = await file.arrayBuffer();
            const workbook = XLSX.read(buffer, { type: "array" });
            const sheet = workbook.Sheets[workbook.SheetNames[0]];
            const rows = XLSX.utils.sheet_to_json(sheet, { defval: "" });

            if (!rows.length) {
                throw new Error("Faylda ma’lumot topilmadi.");
            }

            const updates = {};
            let added = 0;

            rows.forEach(row => {
                const normalized = {};

                Object.keys(row).forEach(key => {
                    normalized[String(key).trim().toLowerCase()] = row[key];
                });

                const name = normalized["f.i.sh."] ??
                    normalized["fish"] ??
                    normalized["talaba"] ??
                    normalized["ism familiya"] ??
                    normalized["fio"] ??
                    "";

                const group = normalized["guruh"] ??
                    normalized["group"] ?? "";

                const course = normalized["bosqich"] ??
                    normalized["kurs"] ??
                    normalized["course"] ?? "";

                if (!String(name).trim() ||
                    !String(group).trim() ||
                    !String(course).trim()) return;

                const duplicate = students.some(s =>
                    String(s.name).trim().toLowerCase() ===
                        String(name).trim().toLowerCase() &&
                    String(s.group).trim() === String(group).trim() &&
                    String(s.course).trim() === String(course).trim()
                );

                if (duplicate) return;

                const id = makeId();

                updates[id] = {
                    name: String(name).trim(),
                    group: String(group).trim(),
                    course: String(course).trim()
                };

                added++;
            });

            if (!added) {
                notify("Yangi talaba topilmadi. Ma’lumotlarni tekshiring.", "error");
            } else {
                await db.ref("students").update(updates);
                notify(`${added} nafar talaba muvaffaqiyatli qo‘shildi.`);
            }

        } catch (error) {
            console.error(error);
            notify("Faylni yuklashda xatolik: " + error.message, "error");
        }

        event.target.value = "";
    });

    // 16. PAROLNI ALMASHTIRISH

    $("passwordForm")?.addEventListener("submit", async event => {
        event.preventDefault();

        if (!isAdmin || !auth.currentUser) return;

        const currentPassword = $("currentAdminPassword")?.value;
        const newPassword = $("newAdminPassword")?.value;
        const repeatPassword = $("repeatAdminPassword")?.value;
        const message = $("passwordMessage");

        if (newPassword.length < 6) {
            if (message) message.textContent =
                "Yangi parol kamida 6 ta belgidan iborat bo‘lishi kerak.";
            return;
        }

        if (newPassword !== repeatPassword) {
            if (message) message.textContent = "Yangi parollar mos kelmadi.";
            return;
        }

        try {
            const credential = firebase.auth.EmailAuthProvider.credential(
                auth.currentUser.email,
                currentPassword
            );

            await auth.currentUser.reauthenticateWithCredential(credential);
            await auth.currentUser.updatePassword(newPassword);

            $("passwordForm").reset();

            if (message) message.textContent = "Parol muvaffaqiyatli yangilandi.";
        } catch (error) {
            console.error(error);
            if (message) message.textContent =
                "Parolni yangilashda xatolik: " + error.message;
        }
    });

    // 17. ADMIN BO‘LIMLARI

    const tabIds = ["studentsTab", "recordsTab", "settingsTab"];

    tabIds.forEach(id => {
        $(id)?.addEventListener("click", () => {
            tabIds.forEach(tabId => {
                $(tabId)?.classList.toggle("active", tabId === id);
            });

            const panelIds = {
                studentsTab: "studentsPanel",
                recordsTab: "recordsPanel",
                settingsTab: "settingsPanel"
            };

            Object.entries(panelIds).forEach(([tab, panel]) => {
                if ($(panel)) {
                    $(panel).style.display = tab === id ? "" : "none";
                }
            });
        });
    });

    // 18. BOSHLANG‘ICH SOZLASH

    if ($("adminLogin")) {
        $("adminLogin").type = "email";
        $("adminLogin").value = "";
        $("adminLogin").placeholder = "Administrator email";
    }

    if ($("filterCourse")) {
        $("filterCourse").addEventListener("change", renderRegistrations);
    }

    console.log("Referat sayti Firebase bilan ishlashga tayyor.");
})();
