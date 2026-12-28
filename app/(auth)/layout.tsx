import Image from "next/image";
export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="tp-studio tp-public tp-auth">
      <div className="tp-scene">
        <Image fill unoptimized preload src="/memories/lake.webp" alt="" />
      </div>
      <section>
        <Image
          width={64}
          height={64}
          unoptimized
          src="/memories/wax.webp"
          alt=""
        />
        {children}
      </section>
    </div>
  );
}
