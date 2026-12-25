import { describe, expect, it, jest } from "bun:test";
import { fireEvent, render, screen } from "@testing-library/react";
import { Dialog } from "../../webapp/components/Dialog";

describe("<Dialog />", () => {
  const renderDialog = () => {
    const onClose = jest.fn();
    render(
      <Dialog title="Something went wrong" description="No device" onClose={onClose}>
        <p>Content</p>
      </Dialog>
    );

    return { onClose, dialog: screen.getByRole<HTMLDialogElement>("dialog") };
  };

  it("is on top of the page, and says what it is about", () => {
    const showModal = jest.spyOn(HTMLDialogElement.prototype, "showModal");
    const { dialog, onClose } = renderDialog();

    expect(showModal).toHaveBeenCalledTimes(1);
    expect(dialog.open).toBe(true);
    expect(screen.getByRole("dialog", { name: "Something went wrong" })).toBe(dialog);
    expect(onClose).not.toHaveBeenCalled();
    showModal.mockRestore();
  });

  it("closes with its button", () => {
    const { dialog, onClose } = renderDialog();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    expect(dialog.open).toBe(false);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes with a click next to it, but not with one on its content", () => {
    const { dialog, onClose } = renderDialog();
    fireEvent.click(screen.getByText("Content"));
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(dialog);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
