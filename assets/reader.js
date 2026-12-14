const menu = document.querySelector('details');
document.addEventListener('click', event => {
  if (menu && !event.target.closest('summary')) menu.open = false;
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu?.open) {
    menu.open = false;
    menu.querySelector('summary').focus();
  }
});

const viewer = document.querySelector('dialog');
const preview = viewer.querySelector('img');
for (const image of document.querySelectorAll('article section img')) {
  image.tabIndex = 0;
  image.setAttribute('role', 'button');
  image.setAttribute('aria-label', '放大查看' + image.alt);
  image.addEventListener('click', () => {
    preview.src = image.currentSrc || image.src;
    preview.alt = image.alt;
    viewer.showModal();
  });
  image.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      image.click();
    }
  });
}
viewer.addEventListener('click', () => viewer.close());
