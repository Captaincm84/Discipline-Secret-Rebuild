import { cn } from "@/lib/utils";

export function BrandLogo({className=""}:{className?:string}) {
  return <span className={cn("brand-logo",className)}>
    <img className="brand-mark-image" src="/discipline-secrets-mark.png" alt=""/>
    <span className="brand-wordmark">Discipline Secrets</span>
  </span>;
}
