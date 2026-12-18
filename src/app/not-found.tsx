import Link from "next/link";
import { auth } from "@/auth";

export default async function NotFound() {
  const session = await auth();
  const homeHref = session?.user?.role === "TEACHER" ? "/admin" : "/";

  return (
    <main className="not-found-stage">
      <div className="not-found-composition">
        <p className="brand">Cozy English with Nadya</p>
        <h1 className="not-found-title">Страница не найдена</h1>
        <p className="not-found-lead">
          Такой страницы нет — возможно, ссылка устарела или адрес набран с
          ошибкой.
        </p>
        <div className="not-found-actions">
          {session?.user ? (
            <Link
              href={homeHref}
              className="not-found-link not-found-link--primary"
            >
              В кабинет
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className="not-found-link not-found-link--primary"
              >
                Войти
              </Link>
              <Link href="/" className="not-found-link">
                На главную
              </Link>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
