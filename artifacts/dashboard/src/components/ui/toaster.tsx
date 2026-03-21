import { CheckCircle2, XCircle } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import {
  Toast,
  ToastClose,
  ToastDescription,
  ToastProvider,
  ToastTitle,
  ToastViewport,
} from "@/components/ui/toast"
import { cn } from "@/lib/utils"

const SUCCESS_DURATION = 4000
const ERROR_DURATION   = 5500

function ProgressBar({ isError, duration }: { isError: boolean; duration: number }) {
  return (
    <div className="absolute bottom-0 left-0 right-0 h-[3px] overflow-hidden rounded-b-xl">
      <div
        className={isError ? "h-full bg-red-500" : "h-full bg-green-500"}
        style={{ animation: "toast-progress linear forwards", animationDuration: `${duration}ms` }}
      />
    </div>
  )
}

export function Toaster() {
  const { toasts } = useToast()

  return (
    <ToastProvider>
      {toasts.map(({ id, title, description, action, variant, ...props }) => {
        const isError  = variant === "destructive"
        const duration = isError ? ERROR_DURATION : SUCCESS_DURATION

        return (
          <Toast
            key={id}
            duration={duration}
            {...props}
            className={cn(
              "group relative overflow-hidden flex items-start gap-3 p-4 pr-9 rounded-xl shadow-2xl border",
              "bg-[#18181b] pointer-events-auto",
              isError
                ? "border-red-500/25 shadow-red-950/40"
                : "border-green-500/25 shadow-green-950/40",
            )}
          >
            <div className={cn(
              "absolute left-0 top-0 bottom-0 w-[3px] rounded-l-xl",
              isError ? "bg-red-500" : "bg-green-500"
            )} />

            <div className="shrink-0 mt-0.5 ml-1">
              {isError
                ? <XCircle className="w-4.5 h-4.5 text-red-400" />
                : <CheckCircle2 className="w-4.5 h-4.5 text-green-400" />
              }
            </div>

            <div className="flex-1 min-w-0">
              {title && (
                <ToastTitle className={cn(
                  "text-sm font-semibold leading-tight",
                  isError ? "text-red-300" : "text-green-300"
                )}>
                  {title}
                </ToastTitle>
              )}
              {description && (
                <ToastDescription className="text-xs text-zinc-400 mt-0.5 leading-relaxed">
                  {description}
                </ToastDescription>
              )}
            </div>

            {action}

            <ToastClose className="absolute top-2 right-2 rounded-md p-0.5 text-zinc-500 hover:text-zinc-200 transition-colors opacity-0 group-hover:opacity-100 focus:opacity-100" />

            <ProgressBar isError={isError} duration={duration} />
          </Toast>
        )
      })}
      <ToastViewport className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 w-full max-w-[360px] p-0" />
    </ToastProvider>
  )
}
