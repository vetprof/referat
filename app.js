(() => {
    "use strict";

    // ==========================================
    // 1. FIREBASE SOZLAMALARI
    // ==========================================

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

    let data = {
        students: [],
        registrations: []
    };

    let toastTimer = null;
    let listenersStarted = false;

    // ==========================================
    // 2. YORDAMCHI FUNKSIYALAR
    // ==========================================

    const today = () => {
        const date = new Date();
        const local = new Date(
            date.getTime() - date.getTimezoneOffset() * 60000
        );
        return local.toISOString().slice(0, 10);
    };

    const makeId = () =>
        crypto.randomUUID
            ? crypto.randomUUID()
            : "id_" + Date.now() + "_" + Math.random().toString(36).slice(2);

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
        if (!toast) return;

        toast.textContent = message;
        toast.classList.add("show");

        clearTimeout(toastTimer);

        toastTimer = setTimeout(() => {
            toast.classList.remove("show");
        }, 3000);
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

    function normalizeStudent(student, id) {
        return {
            id: String(student.id || id || makeId()),
            course: String(student.course ?? student.bosqich ?? ""),
            group: String(student.group ?? student.guruh ?? "").trim(),
            name: String(student.name ?? student.student ?? student.fio ?? "").trim()
        };
    }

    function normalizeRegistration(record, id) {
        return {
            id: String(record.id || id || makeId()),
            number: String(record.number || record.raqam || ""),
            studentId: String(record.studentId || ""),
            student: String(record.student || record.name || record.fio || ""),
            course: String(record.course ?? record.bosqich ?? ""),
            group: String(record.group ?? record.guruh ?? ""),
            topic: String(record.topic ?? record.mavzu ?? ""),
            teacher: String(record.teacher ?? record.rahbar ?? ""),
            date: String(record.date || record.sana || "")
        };
    }

    function objectToArray(value, normalizer) {
        if (!value) return [];

        if (Array.isArray(value)) {
            return value.filter(Boolean).map(item =>
                normalizer(item, item.id)
            );
        }

        return Object.entries(value).map(([key, item]) =>
            normalizer(item || {}, key)
        );
    }

    function getMaxRegistrationNumber() {
        let maximum = 0;

        data.registrations.forEach(record => {
            const match = String(record.number).match(/REF-\d{4}-(\d+)/);
            if (match) {
                maximum = Math.max(maximum, Number(match[1]));
            }
        });

        return maximum;
    }

    function setButtonLoading(button, loading, loadingText = "Kuting...") {
        if (!button) return;

        if (loading) {
            button.dataset.originalText = button.textContent;
            button.disabled = true;
            button.textContent = loadingText;
        } else {
            button.disabled = false;
            button.textContent =
                button.dataset.originalText || button.textContent;
        }
    }

    // ==========================================
    // 3. REGISTRATSIYA MUVAFFAQIYAT OYNASI
    // ==========================================

    function createSuccessModal() {
        if ($("registrationSuccessModal")) return;

        const modal = document.createElement("div");
        modal.id = "registrationSuccessModal";

        modal.innerHTML = `
            <div class="success-modal-card">

                <div class="success-icon">
                    ✓
                </div>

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

        $("closeRegistrationSuccess").addEventListener("click", closeSuccessModal);

        modal.addEventListener("click", event => {
            if (event.target === modal) {
                closeSuccessModal();
            }
        });
    }

    function closeSuccessModal() {
        const modal = $("registrationSuccessModal");
        if (modal) {
            modal.classList.remove("active");
        }
    }

    function showRegistrationSuccess(registration) {
        createSuccessModal();

        $("successStudentName").textContent = registration.student;
        $("successRegistrationNumber").textContent = registration.number;

        $("registrationSuccessModal").classList.add("active");
    }

    // Oyna dizayni
    const successStyle = document.createElement("style");

    successStyle.textContent = `
        #registrationSuccessModal {
            position: fixed;
            inset: 0;
            z-index: 99999;
            display: none;
            align-items: center;
            justify-content: center;
            padding: 20px;
            background: rgba(10, 25, 45, 0.68);
            backdrop-filter: blur(5px);
        }

        #registrationSuccessModal.active {
            display: flex;
        }

        .success-modal-card {
            width: 100%;
            max-width: 440px;
            padding: 32px 26px;
            border-radius: 22px;
            background: #ffffff;
            text-align: center;
            box-shadow: 0 25px 70px rgba(0,0,0,0.22);
            animation: successAppear 0.25s ease;
        }

        @keyframes successAppear {
            from {
                opacity: 0;
                transform: translateY(20px) scale(0.96);
            }
            to {
                opacity: 1;
                transform: translateY(0) scale(1);
            }
        }

        .success-icon {
            width: 68px;
            height: 68px;
            margin: 0 auto 20px;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            background: #e7f8ee;
            color: #16a05d;
            font-size: 42px;
            font-weight: 800;
        }

        .success-modal-card h2 {
            margin: 0 0 10px;
            color: #123b70;
            font-size: 23px;
            line-height: 1.35;
        }

        .success-description {
            margin: 0 0 24px;
            color: #718096;
            font-size: 14px;
        }

        .success-info,
        .success-number-box {
            padding: 16px;
            margin-bottom: 12px;
            border-radius: 12px;
            text-align: left;
        }

        .success-info {
            background: #f3f7fc;
        }

        .success-number-box {
            background: #eaf4ff;
            border: 1px solid #cfe4ff;
        }

        .success-info span,
        .success-number-box span {
            display: block;
            margin-bottom: 7px;
            color: #718096;
            font-size: 12px;
        }

        .success-info strong {
            display: block;
            color: #123b70;
            font-size: 16px;
            overflow-wrap: anywhere;
        }

        .success-number-box strong {
            display: block;
            color: #1768b5;
            font-size: 24px;
            font-weight: 800;
            overflow-wrap: anywhere;
        }

        #closeRegistrationSuccess {
            width: 100%;
            padding: 14px;
            margin-top: 10px;
            border: none;
            border-radius: 11px;
            background: #1768b5;
            color: white;
            font-size: 15px;
            font-weight: 700;
            cursor: pointer;
        }

        #closeRegistrationSuccess:hover {
            background: #123b70;
        }

        @media(max-width: 480px) {
            .success-modal-card {
                padding: 26px 18px;
            }

            .success-modal-card h2 {
                font-size: 20px;
            }

            .success-number-box strong {
                font-size: 21px;
            }
        }
    `;

    document.head.appendChild(successStyle);

    document.addEventListener("keydown", event => {
        if (event.key === "Escape") {
            closeSuccessModal();
        }
    });

    // ==========================================
    // 4. FIREBASE AUTHENTICATION
    // ==========================================

    auth.onAuthStateChanged(async user => {
        currentUser = user;
        isAdmin = Boolean(user && user.uid === ADMIN_UID);

        if (!user) {
            setDatabaseStatus("Bazaga ulanmagan", "offline");
            return;
        }

        setDatabaseStatus("Firebase bilan bog‘landi", "online");

        if (!listenersStarted) {
            listenersStarted = true;
            startDatabaseListeners();
        }

        if (isAdmin) {
            $("loginView").classList.add("hidden");
            $("adminView").classList.remove("hidden");

            await initializeAdminCounter();
            renderAdmin();

        } else {
            $("loginView").classList.remove("hidden");
            $("adminView").classList.add("hidden");
        }
    });

    auth.signInAnonymously().catch(error => {
        console.error("Anonymous authentication:", error);
        setDatabaseStatus("Ulanishda xatolik", "offline");
        notify("Firebase anonim kirish sozlamasini tekshiring.");
    });

    // ==========================================
    // 5. FIREBASE MA'LUMOTLARINI O'QISH
    // ==========================================

    function startDatabaseListeners() {

        db.ref(".info/connected").on("value", snapshot => {
            if (snapshot.val()) {
                setDatabaseStatus("Firebase bilan bog‘landi", "online");
            } else {
                setDatabaseStatus("Internet aloqasi uzildi", "offline");
            }
        });

        db.ref("students").on("value", snapshot => {
            data.students = objectToArray(
                snapshot.val(),
                normalizeStudent
            );

            data.students.sort((a, b) =>
                Number(a.course) - Number(b.course) ||
                a.group.localeCompare(b.group) ||
                a.name.localeCompare(b.name)
            );

            updateStats();
            refreshGroups();
            renderStudents();
        }, error => {
            console.error(error);
            notify("Talabalar bazasini o‘qishda xatolik.");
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
            console.error(error);
            notify("Registratsiyalarni yuklashda xatolik.");
        });
    }

    // ==========================================
    // 6. STATISTIKA
    // ==========================================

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
    }

    // ==========================================
    // 7. BOSQICH, GURUH VA TALABA TANLASH
    // ==========================================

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
        const course = $("courseSelect").value;
        const group = $("groupSelect").value;
        const select = $("studentSelect");

        select.innerHTML =
            '<option value="">Talabani tanlang</option>';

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

    $("courseSelect").addEventListener("change", refreshGroups);
    $("groupSelect").addEventListener("change", refreshStudents);

    // ==========================================
    // 8. YANGI REGISTRATSIYA
    // ==========================================

    $("registrationForm").addEventListener("submit", async event => {
        event.preventDefault();

        if (!currentUser) {
            showMessage(
                "formMessage",
                "Firebase bilan aloqa mavjud emas.",
                true
            );
            return;
        }

        const student = data.students.find(item =>
            item.id === $("studentSelect").value
        );

        if (!student) {
            showMessage(
                "formMessage",
                "Talaba ma’lumotini tanlang.",
                true
            );
            return;
        }

        const topic = $("topicInput").value.trim();
        const teacher = $("teacherInput").value.trim();

        if (!topic || !teacher) {
            showMessage(
                "formMessage",
                "Barcha maydonlarni to‘ldiring.",
                true
            );
            return;
        }

        const button = $("submitRegistration");
        setButtonLoading(button, true, "Ro‘yxatga olinmoqda...");

        try {
            const counterRef = db.ref("meta/lastNumber");

            const result = await counterRef.transaction(current => {
                const oldNumber = Number(current) || 0;
                return oldNumber + 1;
            });

            if (!result.committed) {
                throw new Error(
                    "Registratsiya raqamini olish imkoni bo‘lmadi."
                );
            }

            const serial = Number(result.snapshot.val());
            const year = new Date().getFullYear();

            const registration = {
                id: makeId(),
                number: "REF-" + year + "-" + String(serial).padStart(5, "0"),
                studentId: student.id,
                student: student.name,
                course: student.course,
                group: student.group,
                topic: topic,
                teacher: teacher,
                date: today(),
                createdAt: firebase.database.ServerValue.TIMESTAMP
            };

            const newRef = db.ref("registrations").push();

            await newRef.set(registration);

            // Formani tozalash
            $("registrationForm").reset();
            refreshGroups();

            // Talabaga F.I.Sh. va raqam ko‘rsatiladigan oyna
            showRegistrationSuccess(registration);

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

    // ==========================================
    // 9. UMUMIY REYESTR
    // ==========================================

    function renderRegistrations() {
        const body = $("registrationsBody");
        const search = $("searchInput").value.trim().toLowerCase();
        const course = $("filterCourse").value;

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
            body.innerHTML = rows.map((record, index) => `
                <tr>
                    <td>${index + 1}</td>
                    <td><b>${escapeHTML(record.number)}</b></td>
                    <td>${escapeHTML(record.student)}</td>
                    <td>${escapeHTML(record.course)}-bosqich / ${escapeHTML(record.group)}</td>
                    <td>${escapeHTML(record.topic)}</td>
                    <td>${escapeHTML(record.teacher)}</td>
                    <td>${escapeHTML(record.date)}</td>
                </tr>
            `).join("");
        }

        $("resultCount").textContent = rows.length + " ta yozuv";
    }

    $("searchInput").addEventListener("input", renderRegistrations);
    $("filterCourse").addEventListener("change", renderRegistrations);

    // ==========================================
    // 10. ADMIN MODALI
    // ==========================================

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

    // ==========================================
    // 11. ADMIN LOGIN
    // ==========================================

    $("loginForm").addEventListener("submit", async event => {
        event.preventDefault();

        const login = $("adminLogin").value.trim();
        const password = $("adminPassword").value;
        const button = $("loginForm").querySelector('button[type="submit"]');

        if (!login || !password) {
            showMessage(
                "loginMessage",
                "Login va parolni kiriting.",
                true
            );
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

            $("loginView").classList.add("hidden");
            $("adminView").classList.remove("hidden");
            $("adminPassword").value = "";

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

    // ==========================================
    // 12. ADMIN LOGOUT
    // ==========================================

    $("logoutBtn").addEventListener("click", async () => {
        try {
            await auth.signOut();
            await auth.signInAnonymously();

            isAdmin = false;

            $("adminView").classList.add("hidden");
            $("loginView").classList.remove("hidden");
            $("adminPassword").value = "";

            notify("Admin hisobidan chiqildi.");

        } catch (error) {
            console.error(error);
            notify("Chiqishda xatolik yuz berdi.");
        }
    });

    // ==========================================
    // 13. ADMIN TABLARI
    // ==========================================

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
        renderAdminRecords();
        updateStats();
    }

    // ==========================================
    // 14. TALABALAR RO‘YXATI
    // ==========================================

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
                        <button type="button" data-edit="${escapeHTML(student.id)}">
                            Tahrirlash
                        </button>
                        <button type="button" class="danger"
                            data-delete="${escapeHTML(student.id)}">
                            O‘chirish
                        </button>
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

    // ==========================================
    // 15. TALABA QO‘SHISH VA TAHRIRLASH
    // ==========================================

    $("studentForm").addEventListener("submit", async event => {
        event.preventDefault();

        if (!isAdmin) {
            notify("Bu amal uchun administrator bo‘lishingiz kerak.");
            return;
        }

        const editId = $("studentEditId").value;

        const student = {
            id: editId || makeId(),
            course: $("adminCourse").value,
            group: $("adminGroup").value.trim(),
            name: $("adminStudentName").value.trim()
        };

        if (!student.group || !student.name) {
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
        $("cancelStudentEdit").classList.remove("hidden");

        $("studentForm").scrollIntoView({
            behavior: "smooth",
            block: "center"
        });
    }

    function resetStudentForm() {
        $("studentForm").reset();
        $("studentEditId").value = "";
        $("saveStudentBtn").textContent = "Talabani qo‘shish";
        $("cancelStudentEdit").classList.add("hidden");
    }

    $("cancelStudentEdit").addEventListener("click", resetStudentForm);

    async function deleteStudent(id) {
        if (!isAdmin) return;

        const student = data.students.find(item => item.id === id);
        if (!student) return;

        const confirmed = confirm(
            student.name + " ma’lumotini o‘chirishni tasdiqlaysizmi?"
        );

        if (!confirmed) return;

        try {
            await db.ref("students/" + id).remove();
            notify("Talaba o‘chirildi.");

        } catch (error) {
            console.error(error);
            notify("O‘chirishda xatolik yuz berdi.");
        }
    }

    // ==========================================
    // 16. REGISTRATSIYALARNI ADMINDA KO‘RISH
    // ==========================================

    function renderAdminRecords() {
        const body = $("adminRecordsBody");
        if (!body) return;

        if (!data.registrations.length) {
            body.innerHTML =
                '<tr><td colspan="6" class="empty">Registratsiyalar mavjud emas.</td></tr>';
            return;
        }

        body.innerHTML = data.registrations.map(record => `
            <tr>
                <td>${escapeHTML(record.number)}</td>
                <td>${escapeHTML(record.student)}</td>
                <td>${escapeHTML(record.topic)}</td>
                <td>${escapeHTML(record.teacher)}</td>
                <td>${escapeHTML(record.date)}</td>
                <td>
                    <div class="row-actions">
                        <button type="button"
                            data-record-edit="${escapeHTML(record.id)}">
                            Tahrirlash
                        </button>
                        <button type="button" class="danger"
                            data-record-delete="${escapeHTML(record.id)}">
                            O‘chirish
                        </button>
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

    async function editRecord(id) {
        if (!isAdmin) return;

        const record = data.registrations.find(item => item.id === id);
        if (!record) return;

        const topic = prompt("Referat mavzusi:", record.topic);
        if (topic === null) return;

        const teacher = prompt("Ilmiy rahbar:", record.teacher);
        if (teacher === null) return;

        if (!topic.trim() || !teacher.trim()) {
            notify("Maydonlar bo‘sh bo‘lmasligi kerak.");
            return;
        }

        try {
            await db.ref("registrations/" + id).update({
                topic: topic.trim(),
                teacher: teacher.trim()
            });

            notify("Registratsiya yangilandi.");

        } catch (error) {
            console.error(error);
            notify("Yangilashda xatolik yuz berdi.");
        }
    }

    async function deleteRecord(id) {
        if (!isAdmin) return;

        if (!confirm("Registratsiyani o‘chirishni tasdiqlaysizmi?")) {
            return;
        }

        try {
            await db.ref("registrations/" + id).remove();
            notify("Registratsiya o‘chirildi.");

        } catch (error) {
            console.error(error);
            notify("O‘chirishda xatolik yuz berdi.");
        }
    }

    // ==========================================
    // 17. CSV EKSPORT
    // ==========================================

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

    $("exportStudentsBtn").addEventListener("click", () => {
        if (!isAdmin) return;

        downloadCSV("talabalar.csv", [
            ["course", "group", "name"],
            ...data.students.map(student => [
                student.course,
                student.group,
                student.name
            ])
        ]);
    });

    $("exportRecordsBtn").addEventListener("click", () => {
        if (!isAdmin) return;

        downloadCSV("registratsiyalar.csv", [
            ["raqam", "talaba", "bosqich", "guruh", "mavzu", "rahbar", "sana"],
            ...data.registrations.map(record => [
                record.number,
                record.student,
                record.course,
                record.group,
                record.topic,
                record.teacher,
                record.date
            ])
        ]);
    });

    // ==========================================
    // 18. CSV PARSER
    // ==========================================

    function parseCSVLine(line, delimiter) {
        const result = [];
        let value = "";
        let insideQuotes = false;

        for (let i = 0; i < line.length; i++) {
            const char = line[i];

            if (char === '"') {
                if (insideQuotes && line[i + 1] === '"') {
                    value += '"';
                    i++;
                } else {
                    insideQuotes = !insideQuotes;
                }
            } else if (char === delimiter && !insideQuotes) {
                result.push(value.trim());
                value = "";
            } else {
                value += char;
            }
        }

        result.push(value.trim());
        return result;
    }

    function parseCSV(text) {
        const cleanText = text.replace(/^\uFEFF/, "");
        const lines = cleanText.split(/\r?\n/).filter(line => line.trim());

        if (!lines.length) return [];

        const firstLine = lines[0];
        const delimiter = firstLine.includes(";") ? ";" : ",";

        return lines.map(line => parseCSVLine(line, delimiter));
    }

    // ==========================================
    // 19. CSV IMPORT
    // ==========================================

    $("importStudentsFile").addEventListener("change", async event => {
        if (!isAdmin) {
            notify("CSV yuklash uchun admin bo‘lishingiz kerak.");
            event.target.value = "";
            return;
        }

        const file = event.target.files[0];
        if (!file) return;

        try {
            const text = await file.text();
            const rows = parseCSV(text);

            let added = 0;
            let skipped = 0;

            for (const row of rows) {
                if (row.length < 3) {
                    skipped++;
                    continue;
                }

                const course = String(row[0] || "").trim();
                const group = String(row[1] || "").trim();
                const name = String(row.slice(2).join(" ") || "").trim();

                if (/course|bosqich/i.test(course)) continue;

                if (!["1", "2", "3", "4", "5"].includes(course) ||
                    !group || !name) {
                    skipped++;
                    continue;
                }

                const exists = data.students.some(student =>
                    String(student.course) === course &&
                    student.group.toLowerCase() === group.toLowerCase() &&
                    student.name.toLowerCase() === name.toLowerCase()
                );

                if (exists) {
                    skipped++;
                    continue;
                }

                const student = {
                    id: makeId(),
                    course,
                    group,
                    name
                };

                await db.ref("students/" + student.id).set(student);
                added++;
            }

            notify(
                added + " ta talaba yuklandi. " +
                skipped + " ta qator o‘tkazib yuborildi."
            );

        } catch (error) {
            console.error(error);
            notify("CSV faylni o‘qishda xatolik yuz berdi.");

        } finally {
            event.target.value = "";
        }
    });

    // ==========================================
    // 20. ESKI LOCALSTORAGE MA'LUMOTLARINI KO‘CHIRISH
    // ==========================================

    async function migrateOldData() {
        if (!isAdmin) {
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
        } catch {
            notify("Eski ma’lumotlar fayli noto‘g‘ri formatda.");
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
                const student = normalizeStudent(oldStudent, oldStudent.id);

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
                const record = normalizeRegistration(oldRecord, oldRecord.id);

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

                const id = makeId();
                record.id = id;

                await db.ref("registrations/" + id).set(record);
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

    $("migrateLocalBtn").addEventListener("click", migrateOldData);

    // ==========================================
    // 21. ESKI REGISTRATSIYA RAQAMLARINI HISOBGA OLISH
    // ==========================================

    async function initializeAdminCounter() {
        if (!isAdmin) return;

        try {
            const counterRef = db.ref("meta/lastNumber");
            const snapshot = await counterRef.once("value");

            if (snapshot.val() === null) {
                const maxNumber = getMaxRegistrationNumber();

                if (maxNumber > 0) {
                    await counterRef.transaction(current => {
                        if (current === null) return maxNumber;
                        return current;
                    });
                }
            }
        } catch (error) {
            console.error("Counter initialization:", error);
        }
    }

    // ==========================================
    // 22. ADMIN PAROLINI ALMASHTIRISH
    // ==========================================

    $("passwordForm").addEventListener("submit", async event => {
        event.preventDefault();

        if (!isAdmin || !auth.currentUser) {
            showMessage(
                "passwordMessage",
                "Admin hisobiga kiring.",
                true
            );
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

    // ==========================================
    // 23. DASTLABKI HOLAT
    // ==========================================

    renderRegistrations();
    updateStats();

})();
