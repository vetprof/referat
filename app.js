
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

  if (!window.firebase) {
    alert("Firebase kutubxonalari yuklanmadi. Internet aloqasini tekshiring.");
    return;
  }

  if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
  }

  const auth = firebase.auth();
  const db = firebase.database();

  const $ = id => document.getElementById(id);

  let currentUser = null;
  let isAdmin = false;
  let students = [];
  let registrations = [];
  let dataReady = false;
  let studentsListener = null;
  let registrationsListener = null;

  const today = () => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  };

  const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);

  const showMessage = (id, message, type = "error") => {
    const el = $(id);
    if (!el) return;
    el.textContent = message;
    el.className = `form-message ${type}`;
  };

  const clearMessage = id => {
    const el = $(id);
    if (el) {
      el.textContent = "";
      el.className = "form-message";
    }
  };

  const notify = (message, type = "success") => {
    const container = $("toastContainer");
    if (!container) return;

    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => toast.remove(), 3500);
  };

  const setLoader = hidden => {
    const loader = $("pageLoader");
    if (loader) loader.classList.toggle("hidden", hidden);
  };

  const setDatabaseStatus = message => {
    const el = $("databaseStatus");
    if (el) el.textContent = message;
  };

  const courseLabel = course => `${course}-bosqich`;

  // ==========================================
  // 2. MOBIL MENYU
  // ==========================================

  $("mobileMenuBtn").addEventListener("click", () => {
    $("mobileMenu").classList.toggle("open");
  });

  document.querySelectorAll("#mobileMenu a").forEach(link => {
    link.addEventListener("click", () => $("mobileMenu").classList.remove("open"));
  });

  // ==========================================
  // 3. ADMIN MODAL
  // ==========================================

  const openAdminModal = () => {
    $("adminModal").classList.add("active");
    $("adminModal").setAttribute("aria-hidden", "false");
    updateAdminView();
  };

  const closeAdminModal = () => {
    $("adminModal").classList.remove("active");
    $("adminModal").setAttribute("aria-hidden", "true");
  };

  $("adminOpenBtn").addEventListener("click", openAdminModal);
  $("adminCloseBtn").addEventListener("click", closeAdminModal);

  $("adminModal").addEventListener("click", event => {
    if (event.target === $("adminModal")) closeAdminModal();
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") closeAdminModal();
  });

  function updateAdminView() {
    $("loginView").hidden = isAdmin;
    $("adminView").hidden = !isAdmin;
  }

  // ==========================================
  // 4. ADMIN TABLARI
  // ==========================================

  const tabs = [
    ["studentsTab", "studentsPanel"],
    ["recordsTab", "recordsPanel"],
    ["settingsTab", "settingsPanel"]
  ];

  function showAdminTab(selectedId) {
    tabs.forEach(([tabId, panelId]) => {
      $(tabId).classList.toggle("active", tabId === selectedId);
      $(panelId).hidden = tabId !== selectedId;
    });
  }

  $("studentsTab").addEventListener("click", () => showAdminTab("studentsTab"));
  $("recordsTab").addEventListener("click", () => showAdminTab("recordsTab"));
  $("settingsTab").addEventListener("click", () => showAdminTab("settingsTab"));

  // ==========================================
  // 5. FIREBASE AUTHENTICATION
  // ==========================================

  $("loginForm").addEventListener("submit", async event => {
    event.preventDefault();
    clearMessage("loginMessage");

    const email = $("adminLogin").value.trim();
    const password = $("adminPassword").value;

    try {
      const result = await auth.signInWithEmailAndPassword(email, password);

      if (result.user.uid !== ADMIN_UID) {
        await auth.signOut();
        showMessage("loginMessage", "Bu hisob administrator sifatida ruxsat etilmagan.");
        return;
      }

      notify("Administrator paneliga xush kelibsiz.");
      $("adminPassword").value = "";
    } catch (error) {
      showMessage("loginMessage", authErrorMessage(error));
    }
  });

  function authErrorMessage(error) {
    const code = error?.code || "";
    const messages = {
      "auth/invalid-email": "Elektron pochta manzili noto‘g‘ri.",
      "auth/user-not-found": "Bunday administrator hisobi topilmadi.",
      "auth/wrong-password": "Parol noto‘g‘ri.",
      "auth/invalid-credential": "Elektron pochta yoki parol noto‘g‘ri.",
      "auth/too-many-requests": "Urinishlar ko‘payib ketdi. Keyinroq urinib ko‘ring.",
      "auth/network-request-failed": "Internet aloqasini tekshiring."
    };
    return messages[code] || error.message || "Kirishda xatolik yuz berdi.";
  }

  $("logoutBtn").addEventListener("click", async () => {
    try {
      await auth.signOut();
      closeAdminModal();
      notify("Tizimdan chiqdingiz.");
    } catch (error) {
      notify(error.message, "error");
    }
  });

  auth.onAuthStateChanged(async user => {
    currentUser = user;
    isAdmin = Boolean(user && !user.isAnonymous && user.uid === ADMIN_UID);
    updateAdminView();

    if (!user) {
      try {
        await auth.signInAnonymously();
      } catch (error) {
        console.error("Anonymous auth:", error);
        setDatabaseStatus("Kirish xatosi: " + error.message);
        setLoader(true);
      }
      return;
    }

    if (!dataReady) startDatabaseListeners();
  });

  // ==========================================
  // 6. FIREBASE MA'LUMOTLARINI YUKLASH
  // ==========================================

  function startDatabaseListeners() {
    if (studentsListener || registrationsListener) return;

    studentsListener = db.ref("students");
    registrationsListener = db.ref("registrations");

    studentsListener.on("value", snapshot => {
      students = [];

      snapshot.forEach(child => {
        students.push({
          id: child.key,
          ...child.val()
        });
      });

      students.sort((a, b) =>
        String(a.name || "").localeCompare(String(b.name || ""), "uz")
      );

      renderStudentOptions();
      renderAdminStudents();
      renderStatistics();
      dataReady = true;
      setDatabaseStatus("Firebase bazasiga muvaffaqiyatli ulandi.");
      setLoader(true);
    }, error => {
      console.error(error);
      setDatabaseStatus("Ma’lumotlarni yuklashda xatolik: " + error.message);
      setLoader(true);
    });

    registrationsListener.on("value", snapshot => {
      registrations = [];

      snapshot.forEach(child => {
        registrations.push({
          id: child.key,
          ...child.val()
        });
      });

      registrations.sort((a, b) =>
        String(b.date || "").localeCompare(String(a.date || "")) ||
        String(b.number || "").localeCompare(String(a.number || ""))
      );

      renderPublicRegistry();
      renderAdminRecords();
      renderStatistics();
      setLoader(true);
    }, error => {
      console.error(error);
      notify("Reyestrni yuklashda xatolik: " + error.message, "error");
      setLoader(true);
    });
  }

  // ==========================================
  // 7. TALABA TANLASH
  // ==========================================

  function renderStudentOptions() {
    const course = $("courseSelect").value;
    const groupSelect = $("groupSelect");
    const studentSelect = $("studentSelect");

    const previousGroup = groupSelect.value;
    const previousStudent = studentSelect.value;

    groupSelect.innerHTML = '<option value="">Guruhni tanlang</option>';
    studentSelect.innerHTML = '<option value="">Talabani tanlang</option>';

    if (!course) {
      groupSelect.disabled = true;
      studentSelect.disabled = true;
      groupSelect.innerHTML = '<option value="">Avval bosqichni tanlang</option>';
      studentSelect.innerHTML = '<option value="">Avval guruhni tanlang</option>';
      return;
    }

    const groups = [...new Set(
      students
        .filter(s => String(s.course) === String(course))
        .map(s => String(s.group || "").trim())
        .filter(Boolean)
    )].sort((a, b) => a.localeCompare(b, "uz"));

    groups.forEach(group => {
      const option = document.createElement("option");
      option.value = group;
      option.textContent = group;
      groupSelect.appendChild(option);
    });

    groupSelect.disabled = groups.length === 0;
    if (groups.includes(previousGroup)) groupSelect.value = previousGroup;

    renderStudentsForGroup();

    if (previousStudent && [...studentSelect.options].some(o => o.value === previousStudent)) {
      studentSelect.value = previousStudent;
    }
  }

  function renderStudentsForGroup() {
    const course = $("courseSelect").value;
    const group = $("groupSelect").value;
    const select = $("studentSelect");
    const previous = select.value;

    select.innerHTML = '<option value="">Talabani tanlang</option>';

    if (!course || !group) {
      select.disabled = true;
      return;
    }

    const list = students.filter(s =>
      String(s.course) === String(course) &&
      String(s.group) === String(group)
    );

    list.forEach(student => {
      const option = document.createElement("option");
      option.value = student.id;
      option.textContent = student.name;
      select.appendChild(option);
    });

    select.disabled = list.length === 0;

    if (list.some(s => s.id === previous)) select.value = previous;
  }

  $("courseSelect").addEventListener("change", () => {
    $("groupSelect").value = "";
    $("studentSelect").value = "";
    renderStudentOptions();
  });

  $("groupSelect").addEventListener("change", renderStudentsForGroup);

  // ==========================================
  // 8. REFERAT RO‘YXATDAN O‘TKAZISH
  // ==========================================

  $("registrationForm").addEventListener("submit", async event => {
    event.preventDefault();
    clearMessage("formMessage");

    if (!currentUser) {
      showMessage("formMessage", "Tizimga ulanish kutilmoqda. Birozdan keyin urinib ko‘ring.");
      return;
    }

    const course = $("courseSelect").value;
    const group = $("groupSelect").value;
    const studentId = $("studentSelect").value;
    const topic = $("topicInput").value.trim();
    const teacher = $("teacherInput").value.trim();

    const student = students.find(s =>
      s.id === studentId &&
      String(s.course) === String(course) &&
      String(s.group) === String(group)
    );

    if (!student) {
      showMessage("formMessage", "Talaba ma’lumotlari topilmadi. Qaytadan tanlang.");
      return;
    }

    if (!topic || !teacher) {
      showMessage("formMessage", "Barcha maydonlarni to‘ldiring.");
      return;
    }

    const button = $("submitRegistration");
    button.disabled = true;
    button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saqlanmoqda...';

    try {
      const counterRef = db.ref("meta/nextNumber");
      const transaction = await counterRef.transaction(current => {
        if (current === null) return 2;
        return Number(current) + 1;
      });

      if (!transaction.committed) {
        throw new Error("Reyestr raqamini ajratib bo‘lmadi.");
      }

      const serial = Number(transaction.snapshot.val()) - 1;
      const number = `REF-${new Date().getFullYear()}-${String(serial).padStart(5, "0")}`;

      const record = {
        number,
        studentId: student.id,
        student: student.name,
        course: String(course),
        group,
        topic,
        teacher,
        date: today(),
        createdAt: firebase.database.ServerValue.TIMESTAMP
      };

      const newRef = db.ref("registrations").push();
      await newRef.set(record);

      $("registrationForm").reset();
      $("groupSelect").innerHTML = '<option value="">Avval bosqichni tanlang</option>';
      $("studentSelect").innerHTML = '<option value="">Avval guruhni tanlang</option>';
      $("groupSelect").disabled = true;
      $("studentSelect").disabled = true;

      showMessage("formMessage", `Muvaffaqiyatli ro‘yxatga olindi. Raqam: ${number}`, "success");
      notify("Referat muvaffaqiyatli ro‘yxatga olindi.");
    } catch (error) {
      console.error(error);
      showMessage("formMessage", "Saqlashda xatolik: " + error.message);
    } finally {
      button.disabled = false;
      button.innerHTML = '<i class="fa-solid fa-cloud-arrow-up"></i> Referatni ro‘yxatdan o‘tkazish';
    }
  });

  // ==========================================
  // 9. STATISTIKA
  // ==========================================

  function renderStatistics() {
    $("statTotal").textContent = registrations.length;

    $("statToday").textContent = registrations.filter(r =>
      r.date === today()
    ).length;

    const uniqueStudents = new Set(
      registrations.map(r => r.studentId).filter(Boolean)
    );

    $("statStudents").textContent = uniqueStudents.size;
    $("adminStudentCount").textContent = students.length;
  }

  // ==========================================
  // 10. OMMAVIY REYESTR
  // ==========================================

  function renderPublicRegistry() {
    const body = $("registrationsBody");
    const search = $("searchInput").value.trim().toLocaleLowerCase("uz");
    const course = $("filterCourse").value;

    const filtered = registrations.filter(r => {
      const text = [
        r.number, r.student, r.group, r.topic, r.teacher, r.date
      ].join(" ").toLocaleLowerCase("uz");

      return (!search || text.includes(search)) &&
        (!course || String(r.course) === String(course));
    });

    $("resultCount").textContent = filtered.length;

    if (!filtered.length) {
      body.innerHTML = '<tr><td colspan="8" class="empty-cell">Hozircha ma’lumot topilmadi.</td></tr>';
      return;
    }

    body.innerHTML = filtered.map((r, index) => `
      <tr>
        <td>${index + 1}</td>
        <td><b>${escapeHTML(r.number)}</b></td>
        <td>${escapeHTML(r.student)}</td>
        <td>${escapeHTML(courseLabel(r.course))}</td>
        <td>${escapeHTML(r.group)}</td>
        <td>${escapeHTML(r.topic)}</td>
        <td>${escapeHTML(r.teacher)}</td>
        <td>${escapeHTML(r.date)}</td>
      </tr>
    `).join("");
  }

  $("searchInput").addEventListener("input", renderPublicRegistry);
  $("filterCourse").addEventListener("change", renderPublicRegistry);

  // ==========================================
  // 11. ADMIN TALABALAR JADVALI
  // ==========================================

  function renderAdminStudents() {
    const body = $("adminStudentsBody");

    if (!isAdmin) {
      body.innerHTML = '<tr><td colspan="5" class="empty-cell">Administrator sifatida kiring.</td></tr>';
      return;
    }

    if (!students.length) {
      body.innerHTML = '<tr><td colspan="5" class="empty-cell">Talabalar bazasi hozircha bo‘sh.</td></tr>';
      return;
    }

    body.innerHTML = students.map((s, index) => `
      <tr>
        <td>${index + 1}</td>
        <td>${escapeHTML(courseLabel(s.course))}</td>
        <td>${escapeHTML(s.group)}</td>
        <td>${escapeHTML(s.name)}</td>
        <td>
          <div class="action-buttons">
            <button class="small-action" data-edit-student="${escapeHTML(s.id)}" title="Tahrirlash"><i class="fa-solid fa-pen"></i></button>
            <button class="small-action delete" data-delete-student="${escapeHTML(s.id)}" title="O‘chirish"><i class="fa-solid fa-trash"></i></button>
          </div>
        </td>
      </tr>
    `).join("");
  }

  $("studentForm").addEventListener("submit", async event => {
    event.preventDefault();
    if (!isAdmin) return;

    const id = $("studentEditId").value;
    const course = $("adminCourse").value;
    const group = $("adminGroup").value.trim();
    const name = $("adminStudentName").value.trim();

    if (!course || !group || !name) {
      notify("Barcha maydonlarni to‘ldiring.", "error");
      return;
    }

    const duplicate = students.some(s =>
      s.id !== id &&
      String(s.course) === String(course) &&
      s.group.toLowerCase() === group.toLowerCase() &&
      s.name.toLowerCase() === name.toLowerCase()
    );

    if (duplicate) {
      notify("Bu talaba bazada mavjud.", "error");
      return;
    }

    try {
      const data = { course, group, name };

      if (id) {
        await db.ref("students/" + id).update(data);
        notify("Talaba ma’lumotlari yangilandi.");
      } else {
        await db.ref("students").push(data);
        notify("Talaba bazaga qo‘shildi.");
      }

      resetStudentForm();
    } catch (error) {
      notify("Saqlashda xatolik: " + error.message, "error");
    }
  });

  function resetStudentForm() {
    $("studentForm").reset();
    $("studentEditId").value = "";
    $("saveStudentBtn").innerHTML = '<i class="fa-solid fa-plus"></i> Talaba qo‘shish';
  }

  $("cancelStudentEdit").addEventListener("click", resetStudentForm);

  $("adminStudentsBody").addEventListener("click", async event => {
    const editButton = event.target.closest("[data-edit-student]");
    const deleteButton = event.target.closest("[data-delete-student]");

    if (editButton) {
      const student = students.find(s => s.id === editButton.dataset.editStudent);
      if (!student) return;

      $("studentEditId").value = student.id;
      $("adminCourse").value = student.course;
      $("adminGroup").value = student.group;
      $("adminStudentName").value = student.name;
      $("saveStudentBtn").innerHTML = '<i class="fa-solid fa-floppy-disk"></i> O‘zgarishni saqlash';
      $("studentForm").scrollIntoView({ behavior: "smooth", block: "center" });
    }

    if (deleteButton) {
      const id = deleteButton.dataset.deleteStudent;
      const student = students.find(s => s.id === id);
      if (!student) return;

      if (!confirm(`${student.name} ma’lumotini o‘chirmoqchimisiz?`)) return;

      try {
        await db.ref("students/" + id).remove();
        notify("Talaba o‘chirildi.");
      } catch (error) {
        notify("O‘chirishda xatolik: " + error.message, "error");
      }
    }
  });

  // ==========================================
  // 12. EXCEL / CSV IMPORT
  // ==========================================

  $("importStudentsFile").addEventListener("change", async event => {
    const file = event.target.files[0];
    if (!file || !isAdmin) return;

    try {
      if (!window.XLSX) {
        await loadSheetJS();
      }

      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data, { type: "array" });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(sheet, { defval: "" });

      if (!rows.length) {
        notify("Faylda ma’lumot topilmadi.", "error");
        return;
      }

      let added = 0;
      let skipped = 0;

      for (const row of rows) {
        const normalized = {};
        Object.keys(row).forEach(key => {
          normalized[key.toLowerCase().replace(/[\s._-]/g, "")] = row[key];
        });

        const course = String(
          normalized.bosqich ?? normalized.kurs ?? normalized.course ?? normalized.kursi ?? ""
        ).replace(/[^\d]/g, "").trim();

        const group = String(
          normalized.guruh ?? normalized.group ?? normalized.guruhnomi ?? ""
        ).trim();

        const name = String(
          normalized.fish ?? normalized.talaba ?? normalized.talabafish ??
          normalized.fullname ?? normalized.name ?? normalized.familiyaismsharif ?? ""
        ).trim();

        if (!["1", "2", "3", "4", "5"].includes(course) || !group || !name) {
          skipped++;
          continue;
        }

        const exists = students.some(s =>
          String(s.course) === course &&
          String(s.group).toLowerCase() === group.toLowerCase() &&
          String(s.name).toLowerCase() === name.toLowerCase()
        );

        if (exists) {
          skipped++;
          continue;
        }

        await db.ref("students").push({ course, group, name });
        added++;
      }

      notify(`Yuklandi: ${added} ta. O‘tkazib yuborildi: ${skipped} ta.`);
    } catch (error) {
      console.error(error);
      notify("Faylni o‘qishda xatolik: " + error.message, "error");
    } finally {
      event.target.value = "";
    }
  });

  function loadSheetJS() {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js";
      script.onload = resolve;
      script.onerror = () => reject(new Error("Excel kutubxonasini yuklab bo‘lmadi."));
      document.head.appendChild(script);
    });
  }

  // ==========================================
  // 13. ADMIN REFERATLAR JADVALI
  // ==========================================

  function renderAdminRecords() {
    const body = $("adminRecordsBody");

    if (!isAdmin) {
      body.innerHTML = '<tr><td colspan="9" class="empty-cell">Administrator sifatida kiring.</td></tr>';
      return;
    }

    if (!registrations.length) {
      body.innerHTML = '<tr><td colspan="9" class="empty-cell">Referatlar mavjud emas.</td></tr>';
      return;
    }

    body.innerHTML = registrations.map((r, index) => `
      <tr>
        <td>${index + 1}</td>
        <td><b>${escapeHTML(r.number)}</b></td>
        <td>${escapeHTML(r.student)}</td>
        <td>${escapeHTML(courseLabel(r.course))}</td>
        <td>${escapeHTML(r.group)}</td>
        <td>${escapeHTML(r.topic)}</td>
        <td>${escapeHTML(r.teacher)}</td>
        <td>${escapeHTML(r.date)}</td>
        <td>
          <div class="action-buttons">
            <button class="small-action" data-edit-record="${escapeHTML(r.id)}" title="Tahrirlash"><i class="fa-solid fa-pen"></i></button>
            <button class="small-action delete" data-delete-record="${escapeHTML(r.id)}" title="O‘chirish"><i class="fa-solid fa-trash"></i></button>
          </div>
        </td>
      </tr>
    `).join("");
  }

  $("adminRecordsBody").addEventListener("click", async event => {
    const editButton = event.target.closest("[data-edit-record]");
    const deleteButton = event.target.closest("[data-delete-record]");

    if (editButton) {
      const id = editButton.dataset.editRecord;
      const record = registrations.find(r => r.id === id);
      if (!record) return;

      const topic = prompt("Referat mavzusini tahrirlang:", record.topic);
      if (topic === null) return;

      const teacher = prompt("Mas’ul o‘qituvchi:", record.teacher);
      if (teacher === null) return;

      if (!topic.trim() || !teacher.trim()) {
        notify("Mavzu va o‘qituvchi maydoni bo‘sh bo‘lmasligi kerak.", "error");
        return;
      }

      try {
        await db.ref("registrations/" + id).update({
          topic: topic.trim(),
          teacher: teacher.trim()
        });
        notify("Referat ma’lumotlari yangilandi.");
      } catch (error) {
        notify("Tahrirlashda xatolik: " + error.message, "error");
      }
    }

    if (deleteButton) {
      const id = deleteButton.dataset.deleteRecord;
      const record = registrations.find(r => r.id === id);
      if (!record) return;

      if (!confirm(`${record.number} reyestr raqamli referatni o‘chirmoqchimisiz?`)) return;

      try {
        await db.ref("registrations/" + id).remove();
        notify("Referat o‘chirildi.");
      } catch (error) {
        notify("O‘chirishda xatolik: " + error.message, "error");
      }
    }
  });

  // ==========================================
  // 14. CSV EKSPORT
  // ==========================================

  function downloadCSV(filename, rows) {
    const csv = rows.map(row =>
      row.map(value => `"${String(value ?? "").replace(/"/g, '""')}"`).join(";")
    ).join("\r\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;"
    });

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  $("exportCsvBtn").addEventListener("click", () => {
    if (!isAdmin) return;

    const rows = [
      ["№", "Reyestr raqami", "Talaba", "Bosqich", "Guruh", "Mavzu", "O‘qituvchi", "Sana"],
      ...registrations.map((r, i) => [
        i + 1, r.number, r.student, courseLabel(r.course),
        r.group, r.topic, r.teacher, r.date
      ])
    ];

    downloadCSV("referatlar-reyestri.csv", rows);
    notify("CSV fayl tayyorlandi.");
  });

  // ==========================================
  // 15. ADMIN PAROLINI ALMASHTIRISH
  // ==========================================

  $("passwordForm").addEventListener("submit", async event => {
    event.preventDefault();
    clearMessage("passwordMessage");

    if (!isAdmin || !currentUser || !currentUser.email) {
      showMessage("passwordMessage", "Administrator hisobi topilmadi.");
      return;
    }

    const current = $("currentAdminPassword").value;
    const next = $("newAdminPassword").value;
    const repeat = $("repeatAdminPassword").value;

    if (next.length < 6) {
      showMessage("passwordMessage", "Yangi parol kamida 6 ta belgidan iborat bo‘lsin.");
      return;
    }

    if (next !== repeat) {
      showMessage("passwordMessage", "Yangi parollar bir-biriga mos kelmadi.");
      return;
    }

    try {
      const credential = firebase.auth.EmailAuthProvider.credential(
        currentUser.email,
        current
      );

      await currentUser.reauthenticateWithCredential(credential);
      await currentUser.updatePassword(next);

      $("passwordForm").reset();
      showMessage("passwordMessage", "Administrator paroli muvaffaqiyatli yangilandi.", "success");
      notify("Parol yangilandi.");
    } catch (error) {
      showMessage("passwordMessage", authErrorMessage(error));
    }
  });

  // ==========================================
  // 16. YAKUNIY BOSHLANG‘ICH HOLAT
  // ==========================================

  renderPublicRegistry();
  renderStatistics();
  updateAdminView();
  setDatabaseStatus("Firebase ulanishi kutilmoqda...");

})();
