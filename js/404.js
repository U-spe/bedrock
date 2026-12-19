(() => {
  "use strict";
  const path = document.getElementById("missing-path");
  if (path) path.textContent = window.location.pathname;
})();
