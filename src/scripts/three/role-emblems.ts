import { renderCrtSlot } from '../crt-image';

/**
 * Renders lightweight CRT image-slot placeholders (or dithered photos once supplied)
 * for the 4 role cards on /profile, redrawing automatically on theme switches.
 */
export function initRoleEmblems(): () => void {
  const canvases = Array.from(document.querySelectorAll<HTMLCanvasElement>('canvas[data-role-canvas]'));
  if (!canvases.length) return () => {};

  const renderAll = () => {
    canvases.forEach((canvas) => {
      const roleId = canvas.dataset.roleCanvas || 'role';
      const label = (canvas.dataset.roleLabel || roleId).toUpperCase();
      const imageSrc = canvas.dataset.roleImage || undefined;
      renderCrtSlot(canvas, {
        label,
        hint: `/images/roles/${roleId}.svg`,
        imageSrc,
      });
    });
  };

  renderAll();

  const themeObserver = new MutationObserver(renderAll);
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });

  return () => themeObserver.disconnect();
}
