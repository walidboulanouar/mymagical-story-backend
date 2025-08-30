import { prisma } from "../db/index.js";

// User data interface for type safety
interface UserData {
  id: string;
  email: string;
  name?: string | null;
  role: "USER" | "ADMIN";
  avatarUrl?: string | null;
  provider?: "email" | "google" | "github";
}

// Return type for user operations
interface UserResponse {
  id: string;
  email: string;
  name: string | null;
  role: "USER" | "ADMIN";
  avatarUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Unified User Service for consistent user creation and management
 * Handles both OAuth and email/password users
 */
export class UserService {
  /**
   * Create or update a user in the database
   * Uses upsert to handle both creation and updates
   */
  static async createUser(userData: UserData): Promise<UserResponse> {
    console.log(`🔄 UserService: Creating/updating user ${userData.email}`);
    
    try {
      const user = await prisma.user.upsert({
        where: { id: userData.id },
        update: {
          email: userData.email,
          name: userData.name,
          avatarUrl: userData.avatarUrl,
          updatedAt: new Date(),
        },
        create: {
          id: userData.id,
          email: userData.email,
          name: userData.name,
          role: userData.role,
          avatarUrl: userData.avatarUrl,
        },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          avatarUrl: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      console.log(`✅ UserService: User ${userData.email} processed successfully`);
      return user;
    } catch (error) {
      console.error(`❌ UserService: Failed to create/update user ${userData.email}:`, error);
      throw error;
    }
  }

  /**
   * Sync a Supabase OAuth user to the backend database
   * Extracts user metadata and creates/updates the user
   */
  static async syncSupabaseUser(supabaseUser: any): Promise<UserResponse> {
    console.log(`🔄 UserService: Syncing Supabase user ${supabaseUser.email}`);
    
    // Extract user data from Supabase user object
    const userData: UserData = {
      id: supabaseUser.id,
      email: supabaseUser.email!,
      name: this.extractUserName(supabaseUser),
      role: "USER",
      avatarUrl: this.extractAvatarUrl(supabaseUser),
      provider: this.extractProvider(supabaseUser),
    };

    return this.createUser(userData);
  }

  /**
   * Create user for email/password signup
   * Specifically for traditional email registration
   */
  static async createEmailUser(userData: {
    id: string;
    email: string;
    name?: string | null;
    role?: "USER" | "ADMIN";
  }): Promise<UserResponse> {
    console.log(`🔄 UserService: Creating email user ${userData.email}`);
    
    const userInput: UserData = {
      id: userData.id,
      email: userData.email,
      name: userData.name,
      role: userData.role || "USER",
      avatarUrl: null,
      provider: "email",
    };

    return this.createUser(userInput);
  }

  /**
   * Check if user exists in backend database
   */
  static async userExists(userId: string): Promise<boolean> {
    try {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true },
      });
      
      return !!user;
    } catch (error) {
      console.error(`❌ UserService: Error checking user existence for ${userId}:`, error);
      return false;
    }
  }

  /**
   * Get user by ID with full details
   */
  static async getUserById(userId: string): Promise<UserResponse | null> {
    try {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          avatarUrl: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      return user;
    } catch (error) {
      console.error(`❌ UserService: Error fetching user ${userId}:`, error);
      return null;
    }
  }

  /**
   * Extract user name from Supabase user metadata
   * Tries multiple fields to get the best available name
   */
  private static extractUserName(supabaseUser: any): string | null {
    const metadata = supabaseUser.user_metadata || {};
    
    return (
      metadata.full_name ||
      metadata.name ||
      metadata.username ||
      metadata.display_name ||
      metadata.first_name ||
      null
    );
  }

  /**
   * Extract avatar URL from Supabase user metadata
   * Handles different OAuth provider formats
   */
  private static extractAvatarUrl(supabaseUser: any): string | null {
    const metadata = supabaseUser.user_metadata || {};
    
    return (
      metadata.avatar_url ||
      metadata.picture ||
      metadata.photo ||
      metadata.image ||
      null
    );
  }

  /**
   * Determine the authentication provider
   * Based on Supabase user metadata and app_metadata
   */
  private static extractProvider(supabaseUser: any): "email" | "google" | "github" {
    const appMetadata = supabaseUser.app_metadata || {};
    const providers = appMetadata.providers || [];
    
    if (providers.includes('google')) return 'google';
    if (providers.includes('github')) return 'github';
    
    return 'email';
  }

  /**
   * Bulk sync multiple users (useful for migrations)
   */
  static async bulkSyncUsers(supabaseUsers: any[]): Promise<UserResponse[]> {
    console.log(`🔄 UserService: Bulk syncing ${supabaseUsers.length} users`);
    
    const results: UserResponse[] = [];
    
    for (const supabaseUser of supabaseUsers) {
      try {
        const syncedUser = await this.syncSupabaseUser(supabaseUser);
        results.push(syncedUser);
      } catch (error) {
        console.error(`❌ UserService: Failed to sync user ${supabaseUser.email}:`, error);
        // Continue with other users even if one fails
      }
    }
    
    console.log(`✅ UserService: Bulk sync completed. ${results.length}/${supabaseUsers.length} users synced`);
    return results;
  }

  /**
   * Update user role (admin functionality)
   */
  static async updateUserRole(userId: string, newRole: "USER" | "ADMIN"): Promise<UserResponse | null> {
    try {
      const user = await prisma.user.update({
        where: { id: userId },
        data: { 
          role: newRole,
          updatedAt: new Date(),
        },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          avatarUrl: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      console.log(`✅ UserService: Updated user ${userId} role to ${newRole}`);
      return user;
    } catch (error) {
      console.error(`❌ UserService: Failed to update user ${userId} role:`, error);
      return null;
    }
  }

  /**
   * Delete user (GDPR compliance)
   */
  static async deleteUser(userId: string): Promise<boolean> {
    try {
      await prisma.user.delete({
        where: { id: userId },
      });

      console.log(`✅ UserService: User ${userId} deleted successfully`);
      return true;
    } catch (error) {
      console.error(`❌ UserService: Failed to delete user ${userId}:`, error);
      return false;
    }
  }

  /**
   * Get user statistics (admin dashboard)
   */
  static async getUserStats(): Promise<{
    totalUsers: number;
    oauthUsers: number;
    emailUsers: number;
    adminUsers: number;
    recentUsers: number;
  }> {
    try {
      const [totalUsers, adminUsers, recentUsers] = await Promise.all([
        prisma.user.count(),
        prisma.user.count({ where: { role: 'ADMIN' } }),
        prisma.user.count({
          where: {
            createdAt: {
              gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000), // Last 7 days
            },
          },
        }),
      ]);

      // Note: We don't have a provider field in the current schema
      // These would need to be implemented if provider tracking is needed
      const oauthUsers = 0;
      const emailUsers = totalUsers;

      return {
        totalUsers,
        oauthUsers,
        emailUsers,
        adminUsers,
        recentUsers,
      };
    } catch (error) {
      console.error('❌ UserService: Failed to get user stats:', error);
      throw error;
    }
  }
}

export default UserService;
