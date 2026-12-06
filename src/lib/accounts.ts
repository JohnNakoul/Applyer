/** Sites you can sign in to once so Applyer can apply with your account. */
export const ACCOUNTS: { site: string; url: string; why: string }[] = [
  { site: "LinkedIn", url: "https://www.linkedin.com/login", why: "Easy Apply and LinkedIn job search (opt-in in Settings)." },
  { site: "Google", url: "https://accounts.google.com/ServiceLogin?continue=https://www.google.com/about/careers/applications/", why: "Google Careers applications." },
  { site: "Amazon", url: "https://www.amazon.jobs/en/", why: "amazon.jobs applications (click Sign in on the page)." },
  { site: "Meta", url: "https://www.metacareers.com/login/", why: "Meta Careers applications." },
  { site: "Microsoft", url: "https://apply.careers.microsoft.com/careers", why: "Microsoft Careers applications (click Sign in on the page)." },
  { site: "Apple", url: "https://jobs.apple.com/en-us/profile", why: "Apple Jobs applications (Apple ID)." },
];
