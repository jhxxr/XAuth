try {
  var t = localStorage.getItem("xauth.theme");
  var dark = t === "dark" || (t !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  var r = dark ? "dark" : "light";
  document.documentElement.dataset.theme = r;
  document.documentElement.style.colorScheme = r;
} catch (e) {}
