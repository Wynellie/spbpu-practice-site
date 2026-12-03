"use strict";

const menuToggle = document.querySelector(".menu-toggle");
const siteNav = document.getElementById("site-nav");
const backTop = document.querySelector(".back-top");

menuToggle.hidden = false;

menuToggle.onclick = function () {
  const isOpen = menuToggle.getAttribute("aria-expanded") === "true";
  menuToggle.setAttribute("aria-expanded", String(!isOpen));
};

siteNav.onclick = function (event) {
  if (event.target.closest("a")) {
    menuToggle.setAttribute("aria-expanded", "false");
  }
};

document.addEventListener("keydown", function (event) {
  if (event.key === "Escape" && menuToggle.getAttribute("aria-expanded") === "true") {
    menuToggle.setAttribute("aria-expanded", "false");
    if (menuToggle.offsetWidth > 0) menuToggle.focus();
  }
});

function updateBackTop() {
  backTop.hidden = window.scrollY < 200;
}

window.addEventListener("scroll", updateBackTop);
updateBackTop();
