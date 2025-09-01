import { z } from 'zod';
import { Prisma, PrismaClient, type StoryTemplate } from '../../generated/prisma/client.js';
import { templateFormSchema } from '../../types/template-form-schema.js';

type CreateTemplateInput = z.infer<typeof templateFormSchema> & {
  coverImageUrl?: string;
  previewPages?: number;
};

type UpdateTemplateInput = Partial<CreateTemplateInput>;

export class TemplateCrud {
  private prisma: PrismaClient;

  constructor(prismaInstance: PrismaClient) {
    this.prisma = prismaInstance;
  }

  async create(data: CreateTemplateInput): Promise<StoryTemplate> {
    try {
      const { title, globalStyle, pages, coverImageUrl, previewPages } = data;

      const layoutJson = {
        title,
        globalStyle,
        pages,
      };

      return await this.prisma.storyTemplate.create({
        data: {
          title,
          description: title,
          coverImageUrl: coverImageUrl || '',
          layoutJson,
          previewPages: previewPages || 2,
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientInitializationError) {
        console.error('Database connection error:', error.message);
        throw new Error('Failed to connect to the database.');
      }
      console.error('An unexpected error occurred while creating a template:', error);
      throw new Error('An unexpected error occurred while creating a template.');
    }
  }

  async readOne(id: string): Promise<StoryTemplate | null> {
    try {
      return await this.prisma.storyTemplate.findUnique({
        where: { id },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientInitializationError) {
        console.error('Database connection error:', error.message);
        throw new Error('Failed to connect to the database.');
      }
      console.error(`An unexpected error occurred while reading template ${id}:`, error);
      throw new Error(`An unexpected error occurred while reading template ${id}.`);
    }
  }

  async readAll(options?: { adminOnly?: boolean; userId?: string }): Promise<StoryTemplate[]> {
    try {
      const whereClause = options?.adminOnly && options?.userId
        ? {
            OR: [
              { creatorId: options.userId }, // Admin's own templates
              { isSystem: true }             // System templates
            ]
          }
        : {}; // No filtering for regular users

      console.log('🔍 TemplateCRUD.readAll - Where clause:', JSON.stringify(whereClause, null, 2));
      console.log('👤 Admin filtering for user:', options?.userId);

      const templates = await this.prisma.storyTemplate.findMany({
        where: whereClause,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          title: true,
          description: true,
          coverImageUrl: true,
          layoutJson: true,
          previewPages: true,
          createdAt: true,
          updatedAt: true,
          creatorId: true,
          isSystem: true
        }
      });

      console.log(`📊 Found ${templates.length} templates with current filter`);
      templates.forEach((template, index) => {
        console.log(`  ${index + 1}. ${template.title} - creatorId: ${template.creatorId}, isSystem: ${template.isSystem}`);
      });

      return templates;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientInitializationError) {
        console.error('Database connection error:', error.message);
        throw new Error('Failed to connect to the database.');
      }
      console.error('An unexpected error occurred while reading all templates:', error);
      throw new Error('An unexpected error occurred while reading all templates.');
    }
  }

  // Admin-specific method for reading templates
  async readAllForAdmin(adminId: string): Promise<StoryTemplate[]> {
    return this.readAll({ adminOnly: true, userId: adminId });
  }

  // Admin-specific method for creating templates
  async createForAdmin(data: CreateTemplateInput, adminId: string): Promise<StoryTemplate> {
    try {
      const { title, globalStyle, pages, coverImageUrl, previewPages } = data;

      const layoutJson = {
        title,
        globalStyle,
        pages,
      };

      return await this.prisma.storyTemplate.create({
        data: {
          title,
          description: title,
          coverImageUrl: coverImageUrl || '',
          layoutJson,
          previewPages: previewPages || 2,
          creatorId: adminId, // Set admin as creator
          isSystem: true,     // Mark as system template
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientInitializationError) {
        console.error('Database connection error:', error.message);
        throw new Error('Failed to connect to the database.');
      }
      console.error('An unexpected error occurred while creating admin template:', error);
      throw new Error('An unexpected error occurred while creating admin template.');
    }
  }

  async update(id: string, data: UpdateTemplateInput): Promise<StoryTemplate> {
    try {
      const updateData: any = {};
      if (data.title) {
        updateData.title = data.title;
        updateData.description = data.title;
      }
      if (data.coverImageUrl) {
        updateData.coverImageUrl = data.coverImageUrl;
      }
      if (data.previewPages) {
        updateData.previewPages = data.previewPages;
      }

      const layoutJsonData = {
        title: data.title,
        globalStyle: data.globalStyle,
        pages: data.pages,
      };

      if (Object.keys(layoutJsonData).length > 0) {
        updateData.layoutJson = layoutJsonData;
      }

      return await this.prisma.storyTemplate.update({
        where: { id },
        data: updateData,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientInitializationError) {
        console.error('Database connection error:', error.message);
        throw new Error('Failed to connect to the database.');
      }
      console.error(`An unexpected error occurred while updating template ${id}:`, error);
      throw new Error(`An unexpected error occurred while updating template ${id}.`);
    }
  }

  async deleteOne(id: string): Promise<StoryTemplate> {
    try {
      return await this.prisma.storyTemplate.delete({
        where: { id },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientInitializationError) {
        console.error('Database connection error:', error.message);
        throw new Error('Failed to connect to the database.');
      }
      console.error(`An unexpected error occurred while deleting template ${id}:`, error);
      throw new Error(`An unexpected error occurred while deleting template ${id}.`);
    }
  }

  async deleteMany(ids: string[]): Promise<{ count: number }> {
    try {
      return await this.prisma.storyTemplate.deleteMany({
        where: { id: { in: ids } },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientInitializationError) {
        console.error('Database connection error:', error.message);
        throw new Error('Failed to connect to the database.');
      }
      console.error(`An unexpected error occurred while deleting templates:`, error);
      throw new Error(`An unexpected error occurred while deleting templates.`);
    }
  }
}
