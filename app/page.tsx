import { redirect } from "next/navigation";

// The app has no public home page: everyone starts at the login screen,
// which then sends each role to its own screen.
export default function Home() {
  redirect("/login");
}
