import Image from 'next/image';

export default function PageHeader() {
  return (
    <header className="flex justify-center py-4 sm:py-5">
      <Image
        src="/img/logo.png"
        alt="Limpopo Chefs Academy"
        width={150}
        height={76}
        className="h-auto w-32 sm:w-36"
        priority
      />
    </header>
  );
}
