(function () {
  try {
    var saved = localStorage.getItem("paidago_theme");
    var prefersDark =
      window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;
    var theme =
      saved === "dark" || saved === "light"
        ? saved
        : prefersDark
          ? "dark"
          : "light";
    document.documentElement.dataset.theme = theme;
    var color = theme === "dark" ? "#090A0D" : "#F4F5F7";
    var metas = document.querySelectorAll('meta[name="theme-color"]');
    for (var i = 0; i < metas.length; i++) metas[i].setAttribute("content", color);
  } catch (e) {
    document.documentElement.dataset.theme = "light";
  }
})();
