import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";

const DB_PATH = path.join(process.cwd(), "db.json");

interface DbData {
  contacts: Array<{
    id: string;
    name: string;
    email: string;
    phone: string;
    message: string;
    timestamp: string;
  }>;
  recentLocations: Array<{
    id: string;
    destination: string;
    timestamp: string;
  }>;
}

async function readDb(): Promise<DbData> {
  try {
    const data = await fs.readFile(DB_PATH, "utf-8");
    return JSON.parse(data);
  } catch {
    // File doesn't exist — create default
    const defaultData: DbData = { contacts: [], recentLocations: [] };
    await fs.writeFile(DB_PATH, JSON.stringify(defaultData, null, 2));
    return defaultData;
  }
}

async function writeDb(data: DbData): Promise<void> {
  await fs.writeFile(DB_PATH, JSON.stringify(data, null, 2));
}

// GET — retrieve all contacts and recent locations
export async function GET() {
  const db = await readDb();
  return NextResponse.json(db);
}

// POST — save a new contact or location
export async function POST(request: Request) {
  const body = await request.json();
  const db = await readDb();

  if (body.type === "contact") {
    const contact = {
      id: Date.now().toString(),
      name: body.name || "",
      email: body.email || "",
      phone: body.phone || "",
      message: body.message || "",
      timestamp: new Date().toISOString(),
    };
    db.contacts.unshift(contact);
    // Keep last 50
    if (db.contacts.length > 50) db.contacts = db.contacts.slice(0, 50);
    await writeDb(db);
    return NextResponse.json({ success: true, contact });
  }

  if (body.type === "location") {
    const location = {
      id: Date.now().toString(),
      destination: body.destination || "",
      timestamp: new Date().toISOString(),
    };
    // Remove duplicate
    db.recentLocations = db.recentLocations.filter(
      (l) => l.destination.toLowerCase() !== location.destination.toLowerCase()
    );
    db.recentLocations.unshift(location);
    if (db.recentLocations.length > 20) db.recentLocations = db.recentLocations.slice(0, 20);
    await writeDb(db);
    return NextResponse.json({ success: true, location });
  }

  return NextResponse.json({ error: "Invalid type" }, { status: 400 });
}
