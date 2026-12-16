import { redirect } from "next/navigation";

// The salon operations dashboard is the app home.
export default function Home() {
  redirect("/dashboard");
}
