// lib/auth-mock.ts
// A mock auth provider to simulate a logged-in user until Auth.js is implemented in Phase 4.

export async function getServerSession() {
  return {
    user: {
      id: "60d5ecb8b392d700153c3d5a", // Valid MongoDB ObjectId string
      name: "Test User",
      email: "test@visionbridge.app",
    }
  };
}
