import { Avatar, AvatarFallback, AvatarImage } from "@radix-ui/react-avatar";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { personName } from "@/lib/notifications";

export function ProfileAvatar({ person, className = "" }) {
  const image = typeof person?.image === "string" ? person.image : person?.image?.path;
  const initials = personName(person).trim().split(/\s+/).slice(0, 2).map(word => [...word][0]).join("");
  return <Avatar className={`grid shrink-0 place-items-center overflow-hidden rounded-full bg-violet-900 ${className}`}>
    <AvatarImage src={image} alt="" className="h-full w-full object-cover" />
    <AvatarFallback className="font-semibold uppercase text-violet-100">{initials}</AvatarFallback>
  </Avatar>;
}

export function ProfileView({ person, children }) {
  if (!person) return children;
  return <Dialog>
    <DialogTrigger asChild>{children}</DialogTrigger>
    <DialogContent className="z-[1150] w-[calc(100%-2rem)] max-w-sm rounded-2xl border-white/15 bg-zinc-900 text-white">
      <div className="grid justify-items-center gap-3 text-center">
        <ProfileAvatar person={person} className="h-24 w-24 text-3xl" />
        <DialogTitle className="max-w-full [overflow-wrap:anywhere]">{personName(person)}</DialogTitle>
        <DialogDescription className="max-w-full [overflow-wrap:anywhere] text-zinc-300">
          {person.email || "Chat profile"}
        </DialogDescription>
      </div>
    </DialogContent>
  </Dialog>;
}
