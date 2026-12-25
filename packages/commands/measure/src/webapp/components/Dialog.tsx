import React, { useEffect, useRef } from "react";
import { QuietButton } from "@lantern/web-reporter-ui";

/** On top of the page until it is closed: with its button, with Escape or with a click next to it. */
export const Dialog = ({
  title,
  description,
  onClose,
  children,
}: {
  title: string;
  description: React.ReactNode;
  onClose: () => void;
  children?: React.ReactNode;
}) => {
  const ref = useRef<HTMLDialogElement>(null);
  const close = () => ref.current?.close();

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      aria-describedby="dialog-description"
      onClose={onClose}
      // Its content covers it whole: what lands on the dialog itself is a click next to it
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-160 rounded-xl border border-line bg-page text-ink shadow-2xl backdrop:bg-black/60"
    >
      <div className="flex flex-col gap-5 max-h-[min(44rem,100dvh-2rem)] p-5 sm:p-6">
        <div className="flex flex-col gap-1.5">
          <h2 id="dialog-title" className="text-[22px] leading-tight font-bold tracking-tight">
            {title}
          </h2>
          <p id="dialog-description" className="text-dim whitespace-pre-line wrap-anywhere">
            {description}
          </p>
        </div>
        {children}
        <div className="flex justify-end">
          <QuietButton onClick={close}>Close</QuietButton>
        </div>
      </div>
    </dialog>
  );
};
