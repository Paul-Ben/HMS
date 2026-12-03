export function AuthIntro({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <div className="mb-7">
      <p className="text-[10px] font-bold tracking-[0.22em] text-gold uppercase">{eyebrow}</p>
      <h1 className="mt-2 font-heading text-3xl text-navy">{title}</h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">{description}</p>
    </div>
  );
}
