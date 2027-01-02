(() => {
    "use strict";

    // =====================================================
    // 1. FIREBASE SOZLAMALARI
    // =====================================================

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
    const ADMIN_EMAIL = "aminovsuhrob13@gmail.com";
    const LEGACY_KEY = "samdvmchbu_referat_v1";

    if (!firebase.apps.length) {
        firebase.initializeApp(firebaseConfig);
    }

    const auth = firebase.auth();
    const db = firebase.database();
    const $ = id => document.getElementById(id);

    let currentUser = null;
    let isAdmin = false;
    let listenersStarted = false;
    let studentsLoaded = false;
    let toastTimer = null;

    let data = {
        students: [],
        registrations: [],
        subjects: []
    };

    // =====================================================
    // 2. YORDAMCHI FUNKSIYALAR
    // =====================================================

    function today() {
        const date = new Date();
        const local = new Date(
            date.getTime() - date.getTimezoneOffset() * 60000
        );
        return local.toISOString().slice(0, 10);
    }

    function makeId() {
        return window.crypto?.randomUUID
            ? crypto.randomUUID()
            : "id_" + Date.now() + "_" +
              Math.random().toString(36).slice(2);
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

        if (!toast) {
            alert(message);
            return;
        }

        toast.textContent = message;
        toast.classList.add("show");

        clearTimeout(toastTimer);

        toastTimer = setTimeout(() => {
            toast.classList.remove("show");
        }, 5000);
    }

    function showMessage(id, message, isError = false) {
        const element = $(id);
        if (!element) return;

        element.textContent = message;
        element.className = isError ? "message error" : "message";
    }

    function setDatabaseStatus(message, status = "") {
        const element = $("databaseStatus");
        if (!element) return;

        element.textContent = message;
        element.className = "db-status " + status;
    }

    function setButtonLoading(button, loading, loadingText = "Kuting...") {
        if (!button) return;

        if (loading) {
            if (!button.dataset.originalText) {
                button.dataset.originalText = button.textContent;
            }

            button.disabled = true;
            button.textContent = loadingText;
        } else {
            button.disabled = false;

            if (button.dataset.originalText) {
                button.textContent = button.dataset.originalText;
                delete button.dataset.originalText;
            }
        }
    }

    function getStatusText(record) {
        return record.status === "approved"
            ? "Qabul qilingan"
            : "Kutilmoqda";
    }

    // =====================================================
    // 3. MA'LUMOTLARNI NORMALIZATSIYA QILISH
    // =====================================================

    function normalizeStudent(student, id) {
        return {
            id: String(id || student.id || makeId()),
            course: String(
                student.course ?? student.bosqich ?? ""
            ),
            group: String(
                student.group ?? student.guruh ?? ""
            ).trim(),
            name: String(
                student.name ??
                student.student ??
                student.fio ??
                ""
            ).trim()
        };
    }

    function normalizeSubject(subject, id) {
        let courses = subject.courses || [];

        if (!Array.isArray(courses)) {
            courses = String(courses).split(",");
        }

        return {
            id: String(id || subject.id || makeId()),
            name: String(
                subject.name || subject.title || ""
            ).trim(),
            courses: [...new Set(
                courses
                    .map(item => String(item).trim())
                    .filter(item => ["1", "2", "3", "4", "5"].includes(item))
            )]
        };
    }

    function normalizeRegistration(record, id) {
        return {
            id: String(id || record.id || makeId()),
            number: String(record.number || record.raqam || ""),
            studentId: String(record.studentId || ""),
            student: String(
                record.student || record.name || record.fio || ""
            ),
            course: String(
                record.course ?? record.bosqich ?? ""
            ),
            group: String(
                record.group ?? record.guruh ?? ""
            ),
            topic: String(
                record.topic ?? record.mavzu ?? ""
            ),
            subjectId: String(record.subjectId || ""),
            teacher: String(
                record.teacher ?? record.rahbar ?? ""
            ),
            date: String(record.date || record.sana || ""),
            status: record.status === "approved"
                ? "approved"
                : "pending",
            approvedAt: record.approvedAt || null,
            approvedBy: String(record.approvedBy || ""),
            createdAt: record.createdAt || null
        };
    }

    function objectToArray(value, normalizer) {
        if (!value) return [];

        if (Array.isArray(value)) {
            return value
                .filter(Boolean)
                .map(item => normalizer(item, item.id));
        }

        return Object.entries(value).map(([key, item]) =>
            normalizer(item || {}, key)
        );
    }

    function getMaxRegistrationNumber() {
        let maximum = 0;

        data.registrations.forEach(record => {
            const match = String(record.number).match(
                /REF-\d{4}-(\d+)/
            );

            if (match) {
                maximum = Math.max(maximum, Number(match[1]));
            }
        });

        return maximum;
    }

    // =====================================================
    // 4. MUVAFFAQIYAT OYNASI
    // =====================================================

    function createSuccessModal() {
        if ($("registrationSuccessModal")) return;

        const modal = document.createElement("div");
        modal.id = "registrationSuccessModal";

        modal.innerHTML = `
            <div class="success-modal-card">
                <div class="success-icon">✓</div>

                <h2>Muvaffaqiyatli ro‘yxatdan o‘tdingiz!</h2>

                <p class="success-description">
                    Sizning referat mavzuingiz ro‘yxatga olindi.
                </p>

                <div class="success-info">
                    <span>Talabaning F.I.Sh.</span>
                    <strong id="successStudentName"></strong>
                </div>

                <div class="success-number-box">
                    <span>Registratsiya raqami</span>
                    <strong id="successRegistrationNumber"></strong>
                </div>

                <button type="button" id="closeRegistrationSuccess">
                    Yopish
                </button>
            </div>
        `;

        document.body.appendChild(modal);

        $("closeRegistrationSuccess").addEventListener(
            "click",
            closeSuccessModal
        );

        modal.addEventListener("click", event => {
            if (event.target === modal) closeSuccessModal();
        });
    }

    function closeSuccessModal() {
        $("registrationSuccessModal")?.classList.remove("active");
    }

    function showRegistrationSuccess(registration) {
        createSuccessModal();

        $("successStudentName").textContent = registration.student;
        $("successRegistrationNumber").textContent = registration.number;

        $("registrationSuccessModal").classList.add("active");
    }

    const successStyle = document.createElement("style");

    successStyle.textContent = `
        #registrationSuccessModal {
            position:fixed;
            inset:0;
            z-index:99999;
            display:none;
            align-items:center;
            justify-content:center;
            padding:20px;
            background:rgba(10,25,45,.68);
            backdrop-filter:blur(5px);
        }

        #registrationSuccessModal.active {
            display:flex;
        }

        .success-modal-card {
            width:100%;
            max-width:440px;
            padding:32px 26px;
            border-radius:22px;
            background:#fff;
            text-align:center;
            box-shadow:0 25px 70px rgba(0,0,0,.22);
            animation:successAppear .25s ease;
        }

        @keyframes successAppear {
            from {
                opacity:0;
                transform:translateY(20px) scale(.96);
            }
            to {
                opacity:1;
                transform:translateY(0) scale(1);
            }
        }

        .success-icon {
            width:68px;
            height:68px;
            margin:0 auto 20px;
            border-radius:50%;
            display:flex;
            align-items:center;
            justify-content:center;
            background:#e7f8ee;
            color:#16a05d;
            font-size:42px;
            font-weight:800;
        }

        .success-modal-card h2 {
            margin:0 0 10px;
            color:#123b70;
            font-size:23px;
            line-height:1.35;
        }

        .success-description {
            margin:0 0 24px;
            color:#718096;
            font-size:14px;
        }

        .success-info,
        .success-number-box {
            padding:16px;
            margin-bottom:12px;
            border-radius:12px;
            text-align:left;
        }

        .success-info {
            background:#f3f7fc;
        }

        .success-number-box {
            background:#eaf4ff;
            border:1px solid #cfe4ff;
        }

        .success-info span,
        .success-number-box span {
            display:block;
            margin-bottom:7px;
            color:#718096;
            font-size:12px;
        }

        .success-info strong {
            display:block;
            color:#123b70;
            font-size:16px;
            overflow-wrap:anywhere;
        }

        .success-number-box strong {
            display:block;
            color:#1768b5;
            font-size:24px;
            font-weight:800;
            overflow-wrap:anywhere;
        }

        #closeRegistrationSuccess {
            width:100%;
            padding:14px;
            margin-top:10px;
            border:none;
            border-radius:11px;
            background:#1768b5;
            color:white;
            font-size:15px;
            font-weight:700;
            cursor:pointer;
        }

        #closeRegistrationSuccess:hover {
            background:#123b70;
        }

        @media(max-width:480px) {
            .success-modal-card {
                padding:26px 18px;
            }

            .success-modal-card h2 {
                font-size:20px;
            }

            .success-number-box strong {
                font-size:21px;
            }
        }
    `;

    document.head.appendChild(successStyle);

    document.addEventListener("keydown", event => {
        if (event.key === "Escape") closeSuccessModal();
    });

    // =====================================================
    // 5. AUTHENTICATION
    // =====================================================

    auth.onAuthStateChanged(async user => {
        currentUser = user;
        isAdmin = Boolean(user && user.uid === ADMIN_UID);

        if (!user) {
            setDatabaseStatus("Bazaga ulanmoqda...");

            if (!auth.currentUser) {
                auth.signInAnonymously().catch(error => {
                    console.error("Anonymous authentication:", error);
                    setDatabaseStatus("Ulanishda xatolik", "offline");
                    notify("Firebase anonim kirish sozlamasini tekshiring.");
                });
            }

            return;
        }

        setDatabaseStatus("Firebase bilan bog‘landi", "online");

        if (!listenersStarted) {
            listenersStarted = true;
            startDatabaseListeners();
        }

        if (isAdmin) {
            $("loginView")?.classList.add("hidden");
            $("adminView")?.classList.remove("hidden");

            await initializeAdminCounter();
            renderAdmin();
        } else {
            $("loginView")?.classList.remove("hidden");
            $("adminView")?.classList.add("hidden");
        }
    });

    // =====================================================
    // 6. FIREBASE MA'LUMOTLARINI O'QISH
    // =====================================================

    function startDatabaseListeners() {
        db.ref(".info/connected").on("value", snapshot => {
            if (snapshot.val()) {
                setDatabaseStatus("Firebase bilan bog‘landi", "online");
            } else {
                setDatabaseStatus("Internet aloqasi uzildi", "offline");
            }
        });

        db.ref("subjects").on("value", snapshot => {
            data.subjects = objectToArray(
                snapshot.val(),
                normalizeSubject
            );

            data.subjects.sort((a, b) =>
                a.name.localeCompare(b.name, "uz")
            );

            refreshTopics();
            renderSubjects();
        }, error => {
            console.error("Fanlarni yuklash:", error);
            notify("Fanlarni yuklashda xatolik: " + error.message);
        });

        db.ref("students").on("value", snapshot => {
            data.students = objectToArray(
                snapshot.val(),
                normalizeStudent
            );

            studentsLoaded = true;

            data.students.sort((a, b) =>
                Number(a.course) - Number(b.course) ||
                a.group.localeCompare(b.group) ||
                a.name.localeCompare(b.name, "uz")
            );

            updateStats();
            refreshGroups();
            renderStudents();
        }, error => {
            console.error("Talabalarni yuklash:", error);
            notify("Talabalar bazasini o‘qishda xatolik: " + error.message);
        });

        db.ref("registrations").on("value", snapshot => {
            data.registrations = objectToArray(
                snapshot.val(),
                normalizeRegistration
            );

            data.registrations.sort((a, b) =>
                String(b.date).localeCompare(String(a.date)) ||
                String(b.number).localeCompare(String(a.number))
            );

            updateStats();
            renderRegistrations();
            renderAdminRecords();
        }, error => {
            console.error("Registratsiyalarni yuklash:", error);
            notify("Registratsiyalarni yuklashda xatolik: " + error.message);
        });
    }

    // =====================================================
    // 7. STATISTIKA
    // =====================================================

    function updateStats() {
        if ($("statTotal")) {
            $("statTotal").textContent = data.registrations.length;
        }

        if ($("statToday")) {
            $("statToday").textContent =
                data.registrations.filter(item => item.date === today()).length;
        }

        if ($("statStudents")) {
            $("statStudents").textContent = data.students.length;
        }

        if ($("adminStudentCount")) {
            $("adminStudentCount").textContent =
                data.students.length + " ta talaba";
        }

        if ($("adminSubjectCount")) {
            $("adminSubjectCount").textContent =
                data.subjects.length + " ta fan";
        }
    }

    // =====================================================
    // 8. BOSQICH, GURUH VA TALABA TANLASH
    // =====================================================

    function refreshGroups() {
        const courseSelect = $("courseSelect");
        const groupSelect = $("groupSelect");
        const studentSelect = $("studentSelect");

        if (!courseSelect || !groupSelect || !studentSelect) return;

        const course = courseSelect.value;

        groupSelect.innerHTML = '<option value="">Guruhni tanlang</option>';
        studentSelect.innerHTML =
            '<option value="">Avval guruhni tanlang</option>';

        studentSelect.disabled = true;

        if (!course) {
            groupSelect.disabled = true;
            return;
        }

        const groups = [...new Set(
            data.students
                .filter(student => String(student.course) === course)
                .map(student => student.group)
                .filter(Boolean)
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
        const course = $("courseSelect")?.value;
        const group = $("groupSelect")?.value;
        const select = $("studentSelect");

        if (!select) return;

        select.innerHTML = '<option value="">Talabani tanlang</option>';

        const students = data.students.filter(student =>
            String(student.course) === course &&
            student.group === group
        );

        students.forEach(student => {
            const option = document.createElement("option");
            option.value = student.id;
            option.textContent = student.name;
            select.appendChild(option);
        });

        select.disabled = students.length === 0;
    }

    function refreshTopics() {
        const course = $("courseSelect")?.value;
        const topicSelect = $("topicInput");

        if (!topicSelect) return;

        topicSelect.innerHTML = "";

        if (!course) {
            topicSelect.innerHTML =
                '<option value="">Avval bosqichni tanlang</option>';
            topicSelect.disabled = true;
            return;
        }

        const subjects = data.subjects.filter(subject =>
            subject.courses.includes(String(course))
        );

        if (!subjects.length) {
            topicSelect.innerHTML =
                '<option value="">Bu bosqich uchun fan kiritilmagan</option>';
            topicSelect.disabled = true;
            return;
        }

        topicSelect.innerHTML =
            '<option value="">Fanni tanlang</option>';

        subjects.forEach(subject => {
            const option = document.createElement("option");
            option.value = subject.name;
            option.textContent = subject.name;
            option.dataset.subjectId = subject.id;
            topicSelect.appendChild(option);
        });

        topicSelect.disabled = false;
    }

    $("courseSelect")?.addEventListener("change", () => {
        refreshGroups();
        refreshTopics();
    });

    $("groupSelect")?.addEventListener("change", refreshStudents);

    // =====================================================
    // 9. YANGI REGISTRATSIYA
    // =====================================================

    $("registrationForm")?.addEventListener("submit", async event => {
        event.preventDefault();

        if (!currentUser) {
            showMessage("formMessage", "Firebase bilan aloqa mavjud emas.", true);
            return;
        }

        if (!studentsLoaded) {
            showMessage("formMessage", "Talabalar bazasi hali yuklanmagan.", true);
            return;
        }

        const student = data.students.find(item =>
            item.id === $("studentSelect")?.value
        );

        if (!student) {
            showMessage("formMessage", "Talaba ma’lumotini tanlang.", true);
            return;
        }

        const topic = $("topicInput")?.value.trim();

        const selectedSubject = data.subjects.find(subject =>
            subject.name === topic &&
            subject.courses.includes(String(student.course))
        );

        if (!selectedSubject) {
            showMessage(
                "formMessage",
                "Tanlangan bosqich uchun mavjud fanni tanlang.",
                true
            );
            return;
        }

        const teacher = $("teacherInput")?.value.trim();

        if (!topic || !teacher) {
            showMessage("formMessage", "Barcha maydonlarni to‘ldiring.", true);
            return;
        }

        const button = $("submitRegistration");
        setButtonLoading(button, true, "Ro‘yxatga olinmoqda...");

        try {
            const counterRef = db.ref("meta/lastNumber");

            const result = await counterRef.transaction(current => {
                return (Number(current) || 0) + 1;
            });

            if (!result.committed) {
                throw new Error("Registratsiya raqamini olish imkoni bo‘lmadi.");
            }

            const serial = Number(result.snapshot.val());
            const year = new Date().getFullYear();
            const newRef = db.ref("registrations").push();

            const registration = {
                id: newRef.key,
                number: "REF-" + year + "-" + String(serial).padStart(5, "0"),
                studentId: student.id,
                student: student.name,
                course: student.course,
                group: student.group,
                topic: selectedSubject.name,
                subjectId: selectedSubject.id,
                teacher,
                date: today(),
                status: "pending",
                approvedAt: null,
                approvedBy: "",
                createdAt: firebase.database.ServerValue.TIMESTAMP
            };

            await newRef.set(registration);

            $("registrationForm").reset();
            refreshGroups();
            refreshTopics();

            showRegistrationSuccess(registration);
            showMessage("formMessage", "");
            notify("Referat muvaffaqiyatli ro‘yxatga olindi.");

        } catch (error) {
            console.error("Registration error:", error);

            showMessage(
                "formMessage",
                "Saqlashda xatolik yuz berdi: " + error.message,
                true
            );
        } finally {
            setButtonLoading(button, false);
        }
    });

    // =====================================================
    // 10. UMUMIY REYESTR
    // =====================================================

    function renderRegistrations() {
        const body = $("registrationsBody");
        if (!body) return;

        const search =
            $("searchInput")?.value.trim().toLowerCase() || "";

        const course = $("filterCourse")?.value || "";

        const rows = data.registrations.filter(record => {
            const text = [
                record.number,
                record.student,
                record.group,
                record.topic,
                record.teacher
            ].join(" ").toLowerCase();

            return text.includes(search) &&
                (!course || String(record.course) === course);
        });

        if (!rows.length) {
            body.innerHTML =
                '<tr><td colspan="7" class="empty">Registratsiyalar topilmadi.</td></tr>';
        } else {
            body.innerHTML = rows.map((record, index) => {
                const approved = record.status === "approved";

                return `
                    <tr>
                        <td>${index + 1}</td>
                        <td><b>${escapeHTML(record.number)}</b></td>
                        <td>${escapeHTML(record.student)}</td>
                        <td>
                            ${escapeHTML(record.course)}-bosqich /
                            ${escapeHTML(record.group)}
                        </td>
                        <td>${escapeHTML(record.topic)}</td>
                        <td>${escapeHTML(record.teacher)}</td>
                        <td>
                            ${escapeHTML(record.date)}
                            <div style="
                                margin-top:6px;
                                font-size:12px;
                                font-weight:700;
                                color:${approved ? "#16834a" : "#b7791f"};
                            ">
                                ${approved ? "✓ Qabul qilingan" : "◷ Kutilmoqda"}
                            </div>
                        </td>
                    </tr>
                `;
            }).join("");
        }

        if ($("resultCount")) {
            $("resultCount").textContent = rows.length + " ta yozuv";
        }
    }

    $("searchInput")?.addEventListener("input", renderRegistrations);
    $("filterCourse")?.addEventListener("change", renderRegistrations);

    // =====================================================
    // 11. ADMIN MODALI
    // =====================================================

    $("adminOpenBtn")?.addEventListener("click", () => {
        $("adminModal")?.classList.remove("hidden");
    });

    $("adminCloseBtn")?.addEventListener("click", () => {
        $("adminModal")?.classList.add("hidden");
    });

    $("adminModal")?.addEventListener("click", event => {
        if (event.target === $("adminModal")) {
            $("adminModal").classList.add("hidden");
        }
    });

    // =====================================================
    // 12. ADMIN LOGIN
    // =====================================================

    $("loginForm")?.addEventListener("submit", async event => {
        event.preventDefault();

        const login = $("adminLogin")?.value.trim();
        const password = $("adminPassword")?.value;
        const button = $("loginForm").querySelector('button[type="submit"]');

        if (!login || !password) {
            showMessage("loginMessage", "Login va parolni kiriting.", true);
            return;
        }

        const email = login.toLowerCase() === "admin"
            ? ADMIN_EMAIL
            : login;

        setButtonLoading(button, true, "Tekshirilmoqda...");

        try {
            const credential = await auth.signInWithEmailAndPassword(
                email,
                password
            );

            if (credential.user.uid !== ADMIN_UID) {
                await auth.signOut();
                await auth.signInAnonymously();

                throw new Error(
                    "Bu hisob administrator hisobiga tegishli emas."
                );
            }

            isAdmin = true;

            $("loginView")?.classList.add("hidden");
            $("adminView")?.classList.remove("hidden");
            $("adminPassword").value = "";

            await initializeAdminCounter();
            renderAdmin();

            notify("Administrator paneliga xush kelibsiz.");

        } catch (error) {
            console.error("Admin login:", error);

            showMessage(
                "loginMessage",
                error.code === "auth/invalid-credential" ||
                error.code === "auth/wrong-password"
                    ? "Login yoki parol noto‘g‘ri."
                    : error.message,
                true
            );

            if (!auth.currentUser) {
                try {
                    await auth.signInAnonymously();
                } catch (authError) {
                    console.error(authError);
                }
            }
        } finally {
            setButtonLoading(button, false);
        }
    });

    // =====================================================
    // 13. ADMIN LOGOUT
    // =====================================================

    $("logoutBtn")?.addEventListener("click", async () => {
        try {
            await auth.signOut();
            await auth.signInAnonymously();

            isAdmin = false;

            $("adminView")?.classList.add("hidden");
            $("loginView")?.classList.remove("hidden");

            if ($("adminPassword")) {
                $("adminPassword").value = "";
            }

            notify("Admin hisobidan chiqildi.");

        } catch (error) {
            console.error(error);
            notify("Chiqishda xatolik yuz berdi.");
        }
    });

    // =====================================================
    // 14. ADMIN TABLARI
    // =====================================================

    document.querySelectorAll(".tab").forEach(button => {
        button.addEventListener("click", () => {
            document.querySelectorAll(".tab").forEach(tab =>
                tab.classList.remove("active")
            );

            document.querySelectorAll(".tab-content").forEach(tab =>
                tab.classList.add("hidden")
            );

            button.classList.add("active");

            const target = $(button.dataset.tab);
            if (target) target.classList.remove("hidden");
        });
    });

    function renderAdmin() {
        if (!isAdmin) return;

        renderStudents();
        renderSubjects();
        renderAdminRecords();
        updateStats();
    }

    // =====================================================
    // 15. FANLARNI ADMIN PANELIDA KO'RSATISH
    // =====================================================

    function renderSubjects() {
        const body = $("adminSubjectsBody");
        if (!body) return;

        if ($("adminSubjectCount")) {
            $("adminSubjectCount").textContent =
                data.subjects.length + " ta fan";
        }

        if (!data.subjects.length) {
            body.innerHTML = `
                <tr>
                    <td colspan="3" class="empty">
                        Hozircha fanlar kiritilmagan.
                    </td>
                </tr>
            `;
            return;
        }

        body.innerHTML = data.subjects.map(subject => `
            <tr>
                <td>${escapeHTML(subject.name)}</td>

                <td>
                    ${subject.courses.map(course => `
                        <span class="subject-course-badge">
                            ${escapeHTML(course)}-bosqich
                        </span>
                    `).join(" ")}
                </td>

                <td>
                    <div class="row-actions">
                        <button
                            type="button"
                            data-subject-edit="${escapeHTML(subject.id)}">
                            Tahrirlash
                        </button>

                        <button
                            type="button"
                            class="danger"
                            data-subject-delete="${escapeHTML(subject.id)}">
                            O‘chirish
                        </button>
                    </div>
                </td>
            </tr>
        `).join("");
    }

    // =====================================================
    // 16. FAN QO'SHISH VA TAHRIRLASH
    // =====================================================

    $("subjectForm")?.addEventListener("submit", async event => {
        event.preventDefault();

        if (!isAdmin || auth.currentUser?.uid !== ADMIN_UID) {
            notify("Bu amal faqat administrator uchun.");
            return;
        }

        const editId = $("subjectEditId")?.value || "";
        const name = $("subjectName")?.value.trim() || "";

        const courses = [
            ...document.querySelectorAll(
                'input[name="subjectCourse"]:checked'
            )
        ].map(input => input.value);

        if (!name) {
            notify("Fan nomini kiriting.");
            return;
        }

        if (!courses.length) {
            notify("Kamida bitta bosqichni tanlang.");
            return;
        }

        const duplicate = data.subjects.some(subject =>
            subject.id !== editId &&
            subject.name.toLowerCase() === name.toLowerCase()
        );

        if (duplicate) {
            notify("Bu fan avval kiritilgan.");
            return;
        }

        const id = editId || makeId();

        const subject = {
            id,
            name,
            courses,
            updatedAt: firebase.database.ServerValue.TIMESTAMP
        };

        try {
            await db.ref("subjects/" + id).set(subject);

            resetSubjectForm();

            notify(
                editId
                    ? "Fan ma’lumoti yangilandi."
                    : "Yangi fan muvaffaqiyatli qo‘shildi."
            );

        } catch (error) {
            console.error("Subject save error:", error);
            notify("Fanni saqlashda xatolik: " + error.message);
        }
    });

    function editSubject(id) {
        if (!isAdmin) return;

        const subject = data.subjects.find(item => item.id === id);
        if (!subject) return;

        $("subjectEditId").value = subject.id;
        $("subjectName").value = subject.name;

        document.querySelectorAll(
            'input[name="subjectCourse"]'
        ).forEach(input => {
            input.checked = subject.courses.includes(input.value);
        });

        $("saveSubjectBtn").textContent = "O‘zgarishlarni saqlash";
        $("cancelSubjectEdit")?.classList.remove("hidden");

        $("subjectForm")?.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });
    }

    function resetSubjectForm() {
        $("subjectForm")?.reset();

        if ($("subjectEditId")) {
            $("subjectEditId").value = "";
        }

        if ($("saveSubjectBtn")) {
            $("saveSubjectBtn").textContent = "Fanni qo‘shish";
        }

        $("cancelSubjectEdit")?.classList.add("hidden");
    }

    $("cancelSubjectEdit")?.addEventListener(
        "click",
        resetSubjectForm
    );

    async function deleteSubject(id) {
        if (!isAdmin || auth.currentUser?.uid !== ADMIN_UID) {
            notify("Bu amal faqat administrator uchun.");
            return;
        }

        const subject = data.subjects.find(item => item.id === id);
        if (!subject) return;

        const confirmed = confirm(
            '"' + subject.name + '" fanini o‘chirishni tasdiqlaysizmi?'
        );

        if (!confirmed) return;

        try {
            await db.ref("subjects/" + id).remove();
            notify("Fan muvaffaqiyatli o‘chirildi.");
        } catch (error) {
            console.error("Subject delete error:", error);
            notify("Fanni o‘chirishda xatolik: " + error.message);
        }
    }

    $("adminSubjectsBody")?.addEventListener("click", event => {
        const editButton = event.target.closest("[data-subject-edit]");
        const deleteButton = event.target.closest("[data-subject-delete]");

        if (editButton) {
            editSubject(editButton.dataset.subjectEdit);
            return;
        }

        if (deleteButton) {
            deleteSubject(deleteButton.dataset.subjectDelete);
        }
    });

    // =====================================================
    // 17. TALABALAR RO'YXATI
    // =====================================================

    function renderStudents() {
        const body = $("adminStudentsBody");
        if (!body) return;

        if (!data.students.length) {
            body.innerHTML =
                '<tr><td colspan="4" class="empty">Talabalar bazasi bo‘sh.</td></tr>';
            return;
        }

        body.innerHTML = data.students.map(student => `
            <tr>
                <td>${escapeHTML(student.course)}-bosqich</td>
                <td>${escapeHTML(student.group)}</td>
                <td>${escapeHTML(student.name)}</td>
                <td>
                    <div class="row-actions">
                        <button
                            type="button"
                            data-edit="${escapeHTML(student.id)}">
                            Tahrirlash
                        </button>

                        <button
                            type="button"
                            class="danger"
                            data-delete="${escapeHTML(student.id)}">
                            O‘chirish
                        </button>
                    </div>
                </td>
            </tr>
        `).join("");
    }

    $("adminStudentsBody")?.addEventListener("click", event => {
        const editButton = event.target.closest("[data-edit]");
        const deleteButton = event.target.closest("[data-delete]");

        if (editButton) {
            editStudent(editButton.dataset.edit);
            return;
        }

        if (deleteButton) {
            deleteStudent(deleteButton.dataset.delete);
        }
    });

    // =====================================================
    // 18. TALABA QO'SHISH VA TAHRIRLASH
    // =====================================================

    $("studentForm")?.addEventListener("submit", async event => {
        event.preventDefault();

        if (!isAdmin || auth.currentUser?.uid !== ADMIN_UID) {
            notify("Bu amal uchun administrator bo‘lishingiz kerak.");
            return;
        }

        const editId = $("studentEditId")?.value || "";

        const student = {
            id: editId || makeId(),
            course: $("adminCourse")?.value || "",
            group: $("adminGroup")?.value.trim() || "",
            name: $("adminStudentName")?.value.trim() || ""
        };

        if (!student.course || !student.group || !student.name) {
            notify("Barcha maydonlarni to‘ldiring.");
            return;
        }

        const exists = data.students.some(item =>
            item.id !== editId &&
            String(item.course) === student.course &&
            item.group.toLowerCase() === student.group.toLowerCase() &&
            item.name.toLowerCase() === student.name.toLowerCase()
        );

        if (exists) {
            notify("Bu talaba bazada mavjud.");
            return;
        }

        try {
            await db.ref("students/" + student.id).set(student);
            resetStudentForm();
            notify("Talaba ma’lumoti saqlandi.");
        } catch (error) {
            console.error(error);
            notify("Talabani saqlashda xatolik: " + error.message);
        }
    });

    function editStudent(id) {
        if (!isAdmin) return;

        const student = data.students.find(item => item.id === id);
        if (!student) return;

        $("studentEditId").value = student.id;
        $("adminCourse").value = student.course;
        $("adminGroup").value = student.group;
        $("adminStudentName").value = student.name;

        $("saveStudentBtn").textContent = "Saqlash";
        $("cancelStudentEdit")?.classList.remove("hidden");

        $("studentForm")?.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });
    }

    function resetStudentForm() {
        $("studentForm")?.reset();

        if ($("studentEditId")) {
            $("studentEditId").value = "";
        }

        if ($("saveStudentBtn")) {
            $("saveStudentBtn").textContent = "Talabani qo‘shish";
        }

        $("cancelStudentEdit")?.classList.add("hidden");
    }

    $("cancelStudentEdit")?.addEventListener(
        "click",
        resetStudentForm
    );

    async function deleteStudent(id) {
        if (!isAdmin || auth.currentUser?.uid !== ADMIN_UID) return;

        const student = data.students.find(item => item.id === id);
        if (!student) return;

        if (!confirm(
            student.name + " ma’lumotini o‘chirishni tasdiqlaysizmi?"
        )) return;

        try {
            await db.ref("students/" + id).remove();
            notify("Talaba o‘chirildi.");
        } catch (error) {
            console.error(error);
            notify("O‘chirishda xatolik: " + error.message);
        }
    }

    // =====================================================
    // 19. ADMIN REGISTRATSIYALAR JADVALI
    // =====================================================

    function renderAdminRecords() {
        const body = $("adminRecordsBody");
        if (!body) return;

        if (!data.registrations.length) {
            body.innerHTML = `
                <tr>
                    <td colspan="7" class="empty">
                        Registratsiyalar mavjud emas.
                    </td>
                </tr>
            `;
            return;
        }

        body.innerHTML = data.registrations.map(record => {
            const approved = record.status === "approved";

            return `
                <tr>
                    <td>${escapeHTML(record.number)}</td>
                    <td>${escapeHTML(record.student)}</td>
                    <td>${escapeHTML(record.topic)}</td>
                    <td>${escapeHTML(record.teacher)}</td>
                    <td>${escapeHTML(record.date)}</td>
                    <td>
                        ${approved
                            ? '<span style="color:#16834a;font-weight:700">✓ Tasdiqlangan</span>'
                            : '<span style="color:#b7791f;font-weight:700">◷ Tasdiqlash kutilmoqda</span>'
                        }
                    </td>
                    <td>
                        <div class="row-actions">
                            ${approved
                                ? `<button type="button" disabled
                                    style="background:#e7f8ee;color:#16834a">
                                    ✓ Qabul qilindi
                                   </button>`
                                : `<button type="button"
                                    data-record-approve="${escapeHTML(record.id)}"
                                    style="background:#16834a;color:white">
                                    Qabul qilish
                                   </button>`
                            }

                            <button type="button"
                                data-record-edit="${escapeHTML(record.id)}">
                                Tahrirlash
                            </button>

                            ${!approved
                                ? `<button type="button"
                                    class="danger"
                                    data-record-delete="${escapeHTML(record.id)}">
                                    O‘chirish
                                   </button>`
                                : ""
                            }
                        </div>
                    </td>
                </tr>
            `;
        }).join("");
    }

    // =====================================================
    // 20. REGISTRATSIYA TUGMALARI
    // =====================================================

    $("adminRecordsBody")?.addEventListener("click", async event => {
        const approveButton = event.target.closest("[data-record-approve]");
        const editButton = event.target.closest("[data-record-edit]");
        const deleteButton = event.target.closest("[data-record-delete]");

        if (approveButton) {
            setButtonLoading(approveButton, true, "Tasdiqlanmoqda...");

            try {
                await approveRecord(approveButton.dataset.recordApprove);
            } finally {
                setButtonLoading(approveButton, false);
            }

            return;
        }

        if (editButton) {
            await editRecord(editButton.dataset.recordEdit);
            return;
        }

        if (deleteButton) {
            setButtonLoading(deleteButton, true, "O‘chirilmoqda...");

            try {
                await deleteRecord(deleteButton.dataset.recordDelete);
            } finally {
                setButtonLoading(deleteButton, false);
            }
        }
    });

    // =====================================================
    // 21. REGISTRATSIYANI QABUL QILISH
    // =====================================================

    async function approveRecord(id) {
        if (!isAdmin || auth.currentUser?.uid !== ADMIN_UID) {
            notify("Administrator hisobiga qayta kiring.");
            return;
        }

        const record = data.registrations.find(item => item.id === id);

        if (!record) {
            notify("Registratsiya topilmadi.");
            return;
        }

        if (record.status === "approved") {
            notify("Bu registratsiya avval tasdiqlangan.");
            return;
        }

        if (!confirm(
            record.student + " registratsiyasini qabul qilishni tasdiqlaysizmi?"
        )) return;

        try {
            await db.ref("registrations/" + id).update({
                status: "approved",
                approvedAt: firebase.database.ServerValue.TIMESTAMP,
                approvedBy: ADMIN_UID
            });

            notify("✓ Registratsiya muvaffaqiyatli tasdiqlandi.");
        } catch (error) {
            console.error("Approve error:", error);
            notify("Tasdiqlashda xatolik: " + error.message);
        }
    }

    // =====================================================
    // 22. REGISTRATSIYANI TAHRIRLASH
    // =====================================================

    async function editRecord(id) {
        if (!isAdmin || auth.currentUser?.uid !== ADMIN_UID) {
            notify("Administrator hisobiga qayta kiring.");
            return;
        }

        const record = data.registrations.find(item => item.id === id);

        if (!record) {
            notify("Registratsiya topilmadi.");
            return;
        }

        const topic = prompt("Referat mavzusi:", record.topic);
        if (topic === null) return;

        const teacher = prompt("Fan o‘qituvchisi:", record.teacher);
        if (teacher === null) return;

        if (!topic.trim() || !teacher.trim()) {
            notify("Maydonlar bo‘sh bo‘lmasligi kerak.");
            return;
        }

        try {
            await db.ref("registrations/" + id).update({
                topic: topic.trim(),
                teacher: teacher.trim(),
                editedAt: firebase.database.ServerValue.TIMESTAMP,
                editedBy: ADMIN_UID
            });

            notify("Registratsiya muvaffaqiyatli tahrirlandi.");
        } catch (error) {
            console.error("Edit registration error:", error);
            notify("Tahrirlashda xatolik: " + error.message);
        }
    }

    // =====================================================
    // 23. REGISTRATSIYANI O'CHIRISH
    // =====================================================

    async function deleteRecord(id) {
        if (!isAdmin || auth.currentUser?.uid !== ADMIN_UID) {
            notify("Administrator hisobiga qayta kiring.");
            return;
        }

        const record = data.registrations.find(item => item.id === id);

        if (!record) {
            notify("Registratsiya topilmadi.");
            return;
        }

        if (record.status === "approved") {
            notify("Qabul qilingan registratsiyani o‘chirib bo‘lmaydi.");
            return;
        }

        if (!confirm(
            record.number + " raqamli registratsiyani o‘chirishni tasdiqlaysizmi?"
        )) return;

        try {
            await db.ref("registrations/" + id).remove();
            notify("Registratsiya muvaffaqiyatli o‘chirildi.");
        } catch (error) {
            console.error("Delete registration error:", error);
            notify("O‘chirishda xatolik: " + error.message);
        }
    }

    // =====================================================
    // 24. CSV EKSPORT
    // =====================================================

    function downloadCSV(filename, rows) {
        const content = "\uFEFF" + rows.map(row =>
            row.map(value =>
                '"' + String(value ?? "").replace(/"/g, '""') + '"'
            ).join(";")
        ).join("\r\n");

        const blob = new Blob([content], {
            type: "text/csv;charset=utf-8;"
        });

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = filename;

        document.body.appendChild(link);
        link.click();
        link.remove();

        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    $("exportStudentsBtn")?.addEventListener("click", () => {
        if (!isAdmin) return;

        downloadCSV("talabalar.csv", [
            ["F.I.Sh.", "Bosqich", "Guruh"],
            ...data.students.map(student => [
                student.name,
                student.course,
                student.group
            ])
        ]);
    });

    $("exportRecordsBtn")?.addEventListener("click", () => {
        if (!isAdmin) return;

        downloadCSV("registratsiyalar.csv", [
            [
                "Raqam",
                "Talaba",
                "Bosqich",
                "Guruh",
                "Mavzu",
                "Rahbar",
                "Sana",
                "Holat"
            ],
            ...data.registrations.map(record => [
                record.number,
                record.student,
                record.course,
                record.group,
                record.topic,
                record.teacher,
                record.date,
                getStatusText(record)
            ])
        ]);
    });

    // =====================================================
    // 25. EXCEL KUTUBXONASI
    // =====================================================

    function loadXlsxLibrary() {
        return new Promise((resolve, reject) => {
            if (window.XLSX) {
                resolve(window.XLSX);
                return;
            }

            const script = document.createElement("script");

            script.src =
                "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js";

            script.onload = () => {
                if (window.XLSX) {
                    resolve(window.XLSX);
                } else {
                    reject(new Error("Excel kutubxonasi yuklanmadi."));
                }
            };

            script.onerror = () => {
                reject(new Error(
                    "Excel kutubxonasini yuklab bo‘lmadi. Internetni tekshiring."
                ));
            };

            document.head.appendChild(script);
        });
    }

    // =====================================================
    // 26. CSV/TXT FAYLNI O'QISH
    // =====================================================

    function parseStudentCSV(text) {
        text = text.replace(/^\uFEFF/, "");

        const firstLine = text.split(/\r?\n/).find(line => line.trim());
        if (!firstLine) return [];

        const delimiters = [";", "\t", ","];
        let delimiter = ";";
        let maxCount = -1;

        delimiters.forEach(item => {
            const count = firstLine.split(item).length;

            if (count > maxCount) {
                maxCount = count;
                delimiter = item;
            }
        });

        const rows = [];
        let row = [];
        let value = "";
        let insideQuotes = false;

        for (let i = 0; i < text.length; i++) {
            const char = text[i];

            if (char === '"') {
                if (insideQuotes && text[i + 1] === '"') {
                    value += '"';
                    i++;
                } else {
                    insideQuotes = !insideQuotes;
                }
            } else if (char === delimiter && !insideQuotes) {
                row.push(value.trim());
                value = "";
            } else if (
                (char === "\n" || char === "\r") &&
                !insideQuotes
            ) {
                if (char === "\r" && text[i + 1] === "\n") i++;

                row.push(value.trim());

                if (row.some(cell => cell !== "")) {
                    rows.push(row);
                }

                row = [];
                value = "";
            } else {
                value += char;
            }
        }

        row.push(value.trim());

        if (row.some(cell => cell !== "")) {
            rows.push(row);
        }

        return rows;
    }

    // =====================================================
    // 27. EXCEL/CSV FAYLINI O'QISH
    // =====================================================

    async function readStudentFile(file) {
        const extension = file.name.split(".").pop().toLowerCase();

        if (["xlsx", "xls"].includes(extension)) {
            const XLSX = await loadXlsxLibrary();
            const buffer = await file.arrayBuffer();

            const workbook = XLSX.read(buffer, {
                type: "array"
            });

            const sheetName = workbook.SheetNames[0];

            if (!sheetName) {
                throw new Error("Excel faylida jadval topilmadi.");
            }

            return XLSX.utils.sheet_to_json(
                workbook.Sheets[sheetName],
                {
                    header: 1,
                    defval: "",
                    raw: false
                }
            );
        }

        if (extension === "csv" || extension === "txt") {
            const buffer = await file.arrayBuffer();

            let decodedText;

            try {
                decodedText = new TextDecoder("utf-8", {
                    fatal: true
                }).decode(buffer);
            } catch (error) {
                decodedText = new TextDecoder("windows-1251").decode(buffer);
            }

            return parseStudentCSV(decodedText);
        }

        throw new Error("XLSX, XLS, CSV yoki TXT fayl tanlang.");
    }

    // =====================================================
    // 28. TALABA MA'LUMOTLARINI TOZALASH
    // =====================================================

    function cleanImportedName(value) {
        let name = String(value ?? "").trim();

        name = name
            .replace(/\s+/g, " ")
            .replace(/[ʻʼ`‘’]/g, "‘")
            .replace(/O\s+G\s+LI/gi, "O‘G‘LI")
            .replace(/O‘\s*G‘\s*LI/gi, "O‘G‘LI");

        return name;
    }

    function cleanImportedGroup(value) {
        return String(value ?? "")
            .trim()
            .replace(/\.0$/, "");
    }

    function getImportedCourse(courseValue, groupValue) {
        const courseText = String(courseValue ?? "").trim();

        const courseMatch = courseText.match(/^[1-5](?:\D|$)/);

        if (courseMatch) {
            return courseMatch[0].match(/[1-5]/)[0];
        }

        const group = cleanImportedGroup(groupValue);
        const groupMatch = group.match(/^([1-5])\d{2}$/);

        if (groupMatch) return groupMatch[1];

        return "";
    }

    // =====================================================
    // 29. USTUNLARNI ANIQLASH
    // =====================================================

    function normalizeHeader(value) {
        return String(value || "")
            .toLowerCase()
            .replace(/\s+/g, "")
            .replace(/[.:]/g, "")
            .replace(/ё/g, "е");
    }

    function getStudentColumnIndexes(headerRow) {
        const headers = headerRow.map(normalizeHeader);

        const nameIndex = headers.findIndex(value =>
            value.includes("f.i.sh") ||
            value.includes("fish") ||
            value.includes("fio") ||
            value.includes("familiya") ||
            value.includes("ism") ||
            value.includes("talaba")
        );

        const courseIndex = headers.findIndex(value =>
            value.includes("bosqich") ||
            value.includes("kurs")
        );

        const groupIndex = headers.findIndex(value =>
            value.includes("guruh") ||
            value.includes("group")
        );

        return {
            nameIndex: nameIndex >= 0 ? nameIndex : 0,
            courseIndex: courseIndex >= 0 ? courseIndex : 1,
            groupIndex: groupIndex >= 0 ? groupIndex : 2
        };
    }

    function isStudentHeaderRow(row) {
        const text = row.map(normalizeHeader).join(" ");

        return (
            text.includes("fish") ||
            text.includes("fio") ||
            text.includes("familiya") ||
            text.includes("ism") ||
            text.includes("talaba") ||
            text.includes("bosqich") ||
            text.includes("kurs") ||
            text.includes("guruh") ||
            text.includes("group")
        );
    }

    // =====================================================
    // 30. EXCEL QATORLARINI TALABAGA AYLANTIRISH
    // =====================================================

    function convertStudentRows(rows) {
        if (!rows || !rows.length) {
            throw new Error("Faylda ma’lumot topilmadi.");
        }

        const hasHeader = isStudentHeaderRow(rows[0]);
        const startIndex = hasHeader ? 1 : 0;

        const columns = getStudentColumnIndexes(
            hasHeader ? rows[0] : []
        );

        const students = [];
        let skipped = 0;
        const errors = [];

        for (let i = startIndex; i < rows.length; i++) {
            const row = rows[i];

            if (!row || !row.length) {
                skipped++;
                continue;
            }

            const name = cleanImportedName(row[columns.nameIndex]);
            const courseValue = row[columns.courseIndex];
            const group = cleanImportedGroup(row[columns.groupIndex]);
            const course = getImportedCourse(courseValue, group);

            if (!name || !group || !course) {
                skipped++;
                errors.push((i + 1) + "-qator: ma’lumot yetarli emas");
                continue;
            }

            if (!/^\d{3}$/.test(group)) {
                skipped++;
                errors.push((i + 1) + "-qator: guruh raqami noto‘g‘ri");
                continue;
            }

            students.push({
                id: makeId(),
                course,
                group,
                name
            });
        }

        return {
            students,
            skipped,
            errors
        };
    }

    // =====================================================
    // 31. TAKRORIY TALABALARNI ANIQLASH
    // =====================================================

    function getStudentImportKey(student) {
        return [
            String(student.course).trim(),
            String(student.group).trim().toLowerCase(),
            String(student.name)
                .trim()
                .toLowerCase()
                .replace(/\s+/g, " ")
                .replace(/[ʻʼ`‘’]/g, "'")
        ].join("|");
    }

    // =====================================================
    // 32. EXCEL/CSV ORQALI TALABALAR YUKLASH
    // =====================================================

    const importInput = $("importStudentsFile");

    if (importInput) {
        importInput.setAttribute("accept", ".xlsx,.xls,.csv,.txt");

        importInput.addEventListener("change", async event => {
            const input = event.target;
            const file = input.files[0];

            if (!file) return;

            if (!isAdmin || auth.currentUser?.uid !== ADMIN_UID) {
                notify("Talabalarni yuklash uchun administrator bo‘lishingiz kerak.");
                input.value = "";
                return;
            }

            const button = $("importStudentsBtn");

            setButtonLoading(button, true, "Talabalar yuklanmoqda...");

            try {
                if (!studentsLoaded) {
                    throw new Error(
                        "Talabalar bazasi hali yuklanmagan. Biroz kutib qayta urinib ko‘ring."
                    );
                }

                notify("Fayl o‘qilmoqda...");

                const rows = await readStudentFile(file);
                const result = convertStudentRows(rows);

                if (!result.students.length) {
                    throw new Error(
                        "Fayldan talaba topilmadi. Ustunlar tartibini tekshiring: F.I.Sh. | Bosqich | Guruh."
                    );
                }

                const existingKeys = new Set(
                    data.students.map(getStudentImportKey)
                );

                let added = 0;
                let duplicates = 0;
                let failed = 0;

                for (const student of result.students) {
                    const key = getStudentImportKey(student);

                    if (existingKeys.has(key)) {
                        duplicates++;
                        continue;
                    }

                    try {
                        await db.ref("students/" + student.id).set(student);
                        existingKeys.add(key);
                        added++;
                    } catch (error) {
                        console.error("Talaba yuklash xatosi:", error);
                        failed++;
                    }
                }

                notify(
                    "Yuklash yakunlandi! Qo‘shildi: " + added +
                    " | Takroriy: " + duplicates +
                    " | O‘tkazib yuborildi: " + result.skipped +
                    " | Xatolik: " + failed
                );

                if (result.errors.length) {
                    console.warn(
                        "Import qilinmagan qatorlar:",
                        result.errors
                    );
                }

            } catch (error) {
                console.error("Import xatosi:", error);
                notify("Faylni yuklashda xatolik: " + error.message);
            } finally {
                setButtonLoading(button, false);
                input.value = "";
            }
        });
    }

    // =====================================================
    // 33. ESKI LOCALSTORAGE MA'LUMOTLARINI KO'CHIRISH
    // =====================================================

    async function migrateOldData() {
        if (!isAdmin || auth.currentUser?.uid !== ADMIN_UID) {
            notify("Bu amal faqat administrator uchun.");
            return;
        }

        const raw = localStorage.getItem(LEGACY_KEY);

        if (!raw) {
            notify("Ushbu brauzerda eski ma’lumotlar topilmadi.");
            return;
        }

        let oldData;

        try {
            oldData = JSON.parse(raw);
        } catch (error) {
            notify("Eski ma’lumotlar formati noto‘g‘ri.");
            return;
        }

        const oldStudents = Array.isArray(oldData.students)
            ? oldData.students
            : [];

        const oldRecords = Array.isArray(oldData.registrations)
            ? oldData.registrations
            : [];

        const confirmed = confirm(
            "Eski bazada " + oldStudents.length + " ta talaba va " +
            oldRecords.length + " ta registratsiya bor.\n\n" +
            "Ular Firebase bazasiga takrorlanmaydigan qilib qo‘shiladi. " +
            "Firebase'dagi mavjud ma’lumotlar o‘chirilmaydi. Davom etasizmi?"
        );

        if (!confirmed) return;

        const button = $("migrateLocalBtn");
        setButtonLoading(button, true, "Ko‘chirilmoqda...");

        let studentsAdded = 0;
        let recordsAdded = 0;

        try {
            for (const oldStudent of oldStudents) {
                const student = normalizeStudent(
                    oldStudent,
                    oldStudent.id
                );

                if (!student.course || !student.group || !student.name) {
                    continue;
                }

                const exists = data.students.some(item =>
                    String(item.course) === String(student.course) &&
                    item.group.toLowerCase() === student.group.toLowerCase() &&
                    item.name.toLowerCase() === student.name.toLowerCase()
                );

                if (exists) continue;

                await db.ref("students/" + student.id).set(student);
                studentsAdded++;
            }

            for (const oldRecord of oldRecords) {
                const record = normalizeRegistration(
                    oldRecord,
                    oldRecord.id
                );

                if (!record.number && !record.topic) continue;

                const exists = data.registrations.some(item =>
                    (record.number && item.number === record.number) ||
                    (
                        item.student === record.student &&
                        item.topic.toLowerCase() === record.topic.toLowerCase() &&
                        item.date === record.date
                    )
                );

                if (exists) continue;

                const newRef = db.ref("registrations").push();
                record.id = newRef.key;

                await newRef.set(record);
                recordsAdded++;
            }

            await initializeAdminCounter();

            notify(
                "Ko‘chirish tugadi: " +
                studentsAdded + " ta talaba, " +
                recordsAdded + " ta registratsiya qo‘shildi."
            );

        } catch (error) {
            console.error("Migration error:", error);
            notify("Ko‘chirishda xatolik: " + error.message);
        } finally {
            setButtonLoading(button, false);
        }
    }

    $("migrateLocalBtn")?.addEventListener("click", migrateOldData);

    // =====================================================
    // 34. REGISTRATSIYA RAQAMLARINI HISOBGA OLISH
    // =====================================================

    async function initializeAdminCounter() {
        if (!isAdmin) return;

        try {
            const counterRef = db.ref("meta/lastNumber");
            const snapshot = await counterRef.once("value");

            const current = Number(snapshot.val()) || 0;
            const maximum = getMaxRegistrationNumber();

            if (maximum > current) {
                await counterRef.transaction(value => {
                    const currentValue = Number(value) || 0;
                    return Math.max(currentValue, maximum);
                });
            }
        } catch (error) {
            console.error("Counter initialization:", error);
        }
    }

    // =====================================================
    // 35. ADMIN PAROLINI ALMASHTIRISH
    // =====================================================

    $("passwordForm")?.addEventListener("submit", async event => {
        event.preventDefault();

        if (
            !isAdmin ||
            !auth.currentUser ||
            auth.currentUser.uid !== ADMIN_UID
        ) {
            showMessage("passwordMessage", "Admin hisobiga kiring.", true);
            return;
        }

        const currentPassword = $("currentAdminPassword").value;
        const newPassword = $("newAdminPassword").value;
        const repeatPassword = $("repeatAdminPassword").value;

        if (newPassword.length < 6) {
            showMessage(
                "passwordMessage",
                "Yangi parol kamida 6 ta belgidan iborat bo‘lishi kerak.",
                true
            );
            return;
        }

        if (newPassword !== repeatPassword) {
            showMessage(
                "passwordMessage",
                "Yangi parollar mos emas.",
                true
            );
            return;
        }

        try {
            const user = auth.currentUser;

            const credential = firebase.auth.EmailAuthProvider.credential(
                ADMIN_EMAIL,
                currentPassword
            );

            await user.reauthenticateWithCredential(credential);
            await user.updatePassword(newPassword);

            $("passwordForm").reset();

            showMessage(
                "passwordMessage",
                "Parol muvaffaqiyatli almashtirildi."
            );

        } catch (error) {
            console.error(error);

            showMessage(
                "passwordMessage",
                error.code === "auth/wrong-password" ||
                error.code === "auth/invalid-credential"
                    ? "Joriy parol noto‘g‘ri."
                    : error.message,
                true
            );
        }
    });

    // =====================================================
    // 36. DASTLABKI HOLAT
    // =====================================================

    renderRegistrations();
    updateStats();

})();
