import type { Domain } from "./api/types.js";
import type { Locale } from "./i18n.js";

const ENGLISH_DOMAINS: Record<string, { name: string; description: string }> = {
  algorithms: { name: "Algorithms and data structures", description: "Efficient information representation and systematic problem solving." },
  backend: { name: "Backend and web platforms", description: "Services, communication, and delivery of scalable web applications." },
  cloud: { name: "Cloud and infrastructure", description: "Computing, availability, and automation of distributed infrastructure." },
  "computer-systems": { name: "Computer architecture and systems", description: "Program execution from the processor to operating-system concurrency." },
  cs: { name: "Computer science", description: "Foundations of computing, programming, systems, and networks." },
  "data-ai": { name: "Data and artificial intelligence", description: "Analytics, machine learning, and data-driven AI systems that can be evaluated." },
  "data-platforms": { name: "Data platforms", description: "Analytics processing, streaming, governance, and knowledge retrieval for AI." },
  db: { name: "Databases", description: "Modeling, querying, storage, and consistency of structured data." },
  devops: { name: "DevOps", description: "Reliable software delivery, deployment, and operation through automation and observability." },
  distributed: { name: "Distributed systems", description: "Coordination, messaging, and resilience across connected processes and machines." },
  "human-computing": { name: "Interactive and physical computing", description: "User experience, graphics, games, embedded systems, and the Internet of Things." },
  "programming-languages": { name: "Languages and paradigms", description: "Type, memory, and execution models for expressing programs." },
  "responsible-tech": { name: "Responsible technology", description: "Privacy, accessibility, ethics, and sustainability throughout the technology lifecycle." },
  sec: { name: "Cybersecurity", description: "Protecting systems, identities, applications, and operations against threats." },
  software: { name: "Software engineering", description: "Design, evolution, and verification of maintainable software systems." },
  "web-mobile": { name: "Web and mobile development", description: "Interfaces, client applications, and accessible cross-platform experiences." },
};

export function localizeDomain(domain: Domain, locale: Locale): Pick<Domain, "name" | "description"> {
  return locale === "en" ? ENGLISH_DOMAINS[domain.code] ?? domain : domain;
}
