import * as D from "@radix-ui/react-dialog";
import { X } from "lucide-react";
export function Dialog({
  title,
  close,
  children,
  wide = false,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <D.Root open onOpenChange={(v) => !v && close()}>
      <D.Portal>
        <D.Overlay className="overlay" />
        <D.Content
          aria-describedby={undefined}
          className={"modal " + (wide ? "wide" : "")}
        >
          <div className="row between">
            <D.Title>{title}</D.Title>
            <D.Close aria-label="Close">
              <X />
            </D.Close>
          </div>
          {children}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
