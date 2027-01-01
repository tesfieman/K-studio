const SUPABASE_URL = "DEINE_PROJECT_URL";
const SUPABASE_KEY = "DEIN_PUBLISHABLE_KEY";

const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);



const feed = document.getElementById("feed");
const fileInput = document.getElementById("fileInput");
const panel = document.getElementById("panel");
const content = document.getElementById("panelContent");

let posts = [];
let db;
let currentUser = sessionStorage.getItem("kUser");
let authMode = "login";

const request = indexedDB.open("KStudio", 2);

request.onupgradeneeded = () => {
  const database = request.result;

  if (!database.objectStoreNames.contains("posts")) {
    database.createObjectStore("posts", {
      keyPath: "id",
      autoIncrement: true
    });
  }

  if (database.objectStoreNames.contains("videos")) {
    database.deleteObjectStore("videos");
  }
};

request.onsuccess = () => {
  db = request.result;
  loadPosts();
};

request.onerror = () => {
  alert("Datenbank konnte nicht geöffnet werden.");
};

// Beiträge laden
function loadPosts() {
  const tx = db.transaction("posts", "readonly");
  const req = tx.objectStore("posts").getAll();

  req.onsuccess = () => {
    posts = req.result.reverse();
    renderFeed();
  };
}

// Foto oder Video speichern
function savePost(file, caption = "") {
  const tx = db.transaction("posts", "readwrite");

  tx.objectStore("posts").add({
    file,
    type: file.type.startsWith("image/") ? "image" : "video",
    name: file.name,
    caption,
    user: currentUser || "Gast",
    likes: 0,
    liked: false,
    comments: [],
    date: Date.now()
  });

  tx.oncomplete = loadPosts;
}

// Upload öffnen
document.getElementById("uploadBtn").onclick = () => {
  if (!currentUser) {
    alert("Bitte zuerst einloggen.");
    return;
  }

  fileInput.click();
};

// Datei auswählen
fileInput.onchange = () => {
  const file = fileInput.files[0];

  if (!file) return;

  if (
    !file.type.startsWith("image/") &&
    !file.type.startsWith("video/")
  ) {
    alert("Bitte ein Foto oder Video auswählen.");
    fileInput.value = "";
    return;
  }

  const caption = prompt("Schreibe eine Bildunterschrift:") || "";

  savePost(file, caption);
  fileInput.value = "";
};

// Feed anzeigen
function renderFeed() {
  feed.innerHTML = "";

  if (posts.length === 0) {
    feed.innerHTML = `
      <div id="empty">
        <h2>Willkommen bei K Studio</h2>
        <p>Teile dein erstes Foto oder Video!</p>
      </div>
    `;
    return;
  }

  posts.forEach(post => {
    const card = document.createElement("article");
    card.className = "post-card";

    const postHeader = document.createElement("div");
    postHeader.className = "post-header";

    const avatar = document.createElement("div");
    avatar.className = "post-avatar";
    avatar.textContent = (post.user || "K").charAt(0).toUpperCase();

    const user = document.createElement("strong");
    user.textContent = post.user || "K Studio User";

    postHeader.append(avatar, user);

    // Foto oder Video
    let media;

    if (post.type === "image") {
      media = document.createElement("img");
      media.alt = post.name;
    } else {
      media = document.createElement("video");
      media.controls = true;
      media.loop = true;
      media.playsInline = true;
    }

    media.className = "post-media";
    media.src = URL.createObjectURL(post.file);

    const actions = document.createElement("div");
    actions.className = "post-actions";

    // Likes
    const like = document.createElement("button");
    like.textContent = `${post.liked ? "❤️" : "🤍"} ${post.likes}`;

    like.onclick = () => {
      post.liked = !post.liked;
      post.likes += post.liked ? 1 : -1;
      updatePost(post);
      like.textContent = `${post.liked ? "❤️" : "🤍"} ${post.likes}`;
    };

    // Kommentare
    const comment = document.createElement("button");
    comment.textContent = `💬 ${post.comments.length}`;
    comment.onclick = () => showComments(post);

    actions.append(like, comment);

    // LÖSCHEN – nur eigene Beiträge
    if (currentUser && post.user === currentUser) {
      const deleteBtn = document.createElement("button");
      deleteBtn.textContent = "🗑️ Löschen";
      deleteBtn.className = "delete-btn";

      deleteBtn.onclick = () => {
        const confirmDelete = confirm(
          "Möchtest du dieses Foto oder Video wirklich löschen?"
        );

        if (!confirmDelete) return;

        const tx = db.transaction("posts", "readwrite");
        tx.objectStore("posts").delete(post.id);

        tx.oncomplete = () => {
          loadPosts();
          alert("Beitrag wurde gelöscht!");
        };

        tx.onerror = () => {
          alert("Löschen fehlgeschlagen.");
        };
      };

      actions.append(deleteBtn);
    }

    const caption = document.createElement("p");
    caption.className = "post-caption";
    caption.textContent = post.caption;

    card.append(postHeader, media, actions, caption);
    feed.append(card);
  });
}

// Beitrag aktualisieren
function updatePost(post) {
  const tx = db.transaction("posts", "readwrite");
  tx.objectStore("posts").put(post);
}

// Kommentare
function showComments(post) {
  panel.hidden = false;

  content.innerHTML = `
    <h2>Kommentare</h2>
    <div id="commentList"></div>
    <input id="commentInput" placeholder="Kommentar schreiben">
    <button id="sendComment">Senden</button>
  `;

  const list = document.getElementById("commentList");

  function displayComments() {
    list.innerHTML = "";

    post.comments.forEach(comment => {
      const p = document.createElement("p");

      if (typeof comment === "string") {
        p.textContent = comment;
      } else {
        p.textContent =
          (comment.user || "Unbekannt") + ": " +
          (comment.text || "");
      }

      list.append(p);
    });
  }

  displayComments();

  document.getElementById("sendComment").onclick = () => {
    const input = document.getElementById("commentInput");
    const value = input.value.trim();

    if (!value) return;

    post.comments.push({
      user: currentUser || "Gast",
      text: value
    });

    updatePost(post);
    displayComments();
    input.value = "";
  };
}

// Suche
document.getElementById("searchBtn").onclick = () => {
  panel.hidden = false;

  content.innerHTML = `
    <h2>Beiträge suchen</h2>
    <input id="searchInput" placeholder="Benutzer oder Beitrag suchen">
    <div id="results"></div>
  `;

  document.getElementById("searchInput").oninput = e => {
    const query = e.target.value.toLowerCase();
    const results = document.getElementById("results");

    results.innerHTML = "";

    posts.filter(post =>
      (post.name + " " + post.user + " " + post.caption)
        .toLowerCase()
        .includes(query)
    ).forEach(post => {
      const p = document.createElement("p");
      p.textContent = `${post.user}: ${post.caption || post.name}`;
      results.append(p);
    });
  };
};

// Profil
document.getElementById("profileBtn").onclick = () => {
  panel.hidden = false;

  const myPosts = posts.filter(post => post.user === currentUser);

  content.innerHTML = `
    <h2>👤 Mein Profil</h2>
    <p>Benutzer: ${escapeHTML(currentUser || "Gast")}</p>
    <p>Beiträge: ${myPosts.length}</p>
    <button id="logoutBtn">Abmelden</button>
  `;

  document.getElementById("logoutBtn").onclick = () => {
    sessionStorage.removeItem("kUser");
    currentUser = null;
    panel.hidden = true;
    auth.hidden = false;
    document.getElementById("loginTab").click();
  };
};

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

// Navigation
document.getElementById("homeBtn").onclick = () => {
  panel.hidden = true;
  feed.scrollTop = 0;
};

document.getElementById("closePanel").onclick = () => {
  panel.hidden = true;
};

// Anmeldung
const auth = document.getElementById("auth");
const authForm = document.getElementById("authForm");
const username = document.getElementById("username");
const email = document.getElementById("email");
const password = document.getElementById("password");
const message = document.getElementById("authMessage");
const submitAuth = document.getElementById("submitAuth");

if (currentUser) auth.hidden = true;

document.getElementById("loginTab").onclick = () => {
  authMode = "login";
  username.hidden = true;
  username.required = false;
  submitAuth.textContent = "Einloggen";
  message.textContent = "";
};

document.getElementById("registerTab").onclick = () => {
  authMode = "register";
  username.hidden = false;
  username.required = true;
  submitAuth.textContent = "Konto erstellen";
  message.textContent = "";
};

document.getElementById("showPassword").onchange = e => {
  password.type = e.target.checked ? "text" : "password";
};

async function hashPassword(value) {
  const data = new TextEncoder().encode(value);
  const hash = await crypto.subtle.digest("SHA-256", data);

  return Array.from(new Uint8Array(hash))
    .map(b => b.toString(16).padStart(2, "0"))
    .join("");
}

authForm.onsubmit = async e => {
  e.preventDefault();

  const mail = email.value.trim().toLowerCase();
  const accounts = JSON.parse(
    localStorage.getItem("kAccounts") || "[]"
  );

  try {
    const hash = await hashPassword(password.value);

    if (authMode === "register") {
      if (accounts.some(a => a.email === mail)) {
        message.textContent = "E-Mail bereits registriert!";
        return;
      }

      accounts.push({
        name: username.value.trim(),
        email: mail,
        password: hash
      });

      localStorage.setItem("kAccounts", JSON.stringify(accounts));

      message.style.color = "lightgreen";
      message.textContent = "Konto erstellt! Bitte einloggen.";
      document.getElementById("loginTab").click();
      password.value = "";
      return;
    }

    const account = accounts.find(
      a => a.email === mail && a.password === hash
    );

    if (!account) {
      message.textContent = "E-Mail oder Passwort falsch!";
      return;
    }

    currentUser = account.name;
    sessionStorage.setItem("kUser", currentUser);

    auth.hidden = true;
    authForm.reset();
    message.textContent = "";

    loadPosts();

  } catch {
    message.textContent = "Login nicht möglich. Bitte localhost verwenden.";
  }
};
