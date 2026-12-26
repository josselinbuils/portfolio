/** Closes the popover that has an element. */
export function hidePopover(element: Element): void {
  element.closest<HTMLElement>('[popover]')?.hidePopover();
}
