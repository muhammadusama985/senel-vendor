import { useState, useEffect, useCallback } from 'react';
import api from '../api/client';
import { Product, ProductFormData, Category } from '../types/product';
import toast from 'react-hot-toast';
import { useTheme } from '../context/ThemeContext';
import { useI18n } from '../context/I18nContext';

const getApiOrigin = () => {
  const baseUrl = import.meta.env.VITE_API_URL || 'https://holiday-occurrence-grace-display.trycloudflare.com/api/v1';
  try {
    const parsed = new URL(baseUrl);
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return 'https://holiday-occurrence-grace-display.trycloudflare.com';
  }
};

const resolveMediaUrl = (value: unknown): string => {
  const raw = asCleanString(value).trim();
  if (!raw) return '';

  if (raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('blob:')) {
    try {
      const mediaUrl = new URL(raw);
      const apiUrl = new URL(getApiOrigin());
      if (mediaUrl.hostname === 'localhost' || mediaUrl.hostname === '127.0.0.1') {
        mediaUrl.protocol = apiUrl.protocol;
        mediaUrl.hostname = apiUrl.hostname;
        mediaUrl.port = apiUrl.port;
        return mediaUrl.toString();
      }
    } catch {
      return raw;
    }
    return raw;
  }

  if (raw.startsWith('/')) return `${getApiOrigin()}${raw}`;
  return `${getApiOrigin()}/${raw}`;
};

const asCleanString = (value: unknown): string => {
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  if (!value || typeof value !== 'object') return '';

  const candidate = value as Record<string, unknown>;
  if (typeof candidate.url === 'string') return candidate.url;
  if (typeof candidate.imageUrl === 'string') return candidate.imageUrl;
  if (typeof candidate.fileUrl === 'string') return candidate.fileUrl;
  if (typeof candidate.src === 'string') return candidate.src;
  if (typeof candidate.name === 'string') return candidate.name;
  if (typeof candidate.title === 'string') return candidate.title;

  return '';
};

const normalizeImageUrls = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => resolveMediaUrl(item))
    .filter((item) => item.trim().length > 0);
};

const normalizeProduct = (product: any): Product => ({
  ...product,
  title: asCleanString(product?.title),
  titleML: product?.titleML ? { en: asCleanString(product.titleML.en || product.title), de: asCleanString(product.titleML.de), tr: asCleanString(product.titleML.tr) } : undefined,
  description: asCleanString(product?.description),
  country: asCleanString(product?.country),
  imageUrls: normalizeImageUrls(product?.imageUrls),
  variants: Array.isArray(product?.variants)
    ? product.variants.map((variant: any) => ({
        ...variant,
        sku: asCleanString(variant?.sku),
        imageUrls: normalizeImageUrls(variant?.imageUrls),
      }))
    : [],
});

const normalizeCategory = (category: any): Category => ({
  ...category,
  name: asCleanString(category?.name),
  slug: asCleanString(category?.slug),
});

export const useProducts = () => {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [categories, setCategories] = useState<Category[]>([]);
  const { colors } = useTheme();
  const { language, t } = useI18n();

  const fetchProducts = useCallback(async (pageNum = page, status?: string) => {
    setLoading(true);
    try {
      const params: any = { page: pageNum, limit };
      if (status) params.status = status;

      const response = await api.get('/products/me', { params });
      setProducts((response.data.products || []).map(normalizeProduct));
      setTotal(response.data.total || 0);
      setPage(response.data.page || 1);
    } catch (error) {
      console.error('Error fetching products:', error);
      toast.error(t('failedLoadProducts', 'Failed to load products'), {
        style: { backgroundColor: colors.accentRed, color: 'white' }
      });
    } finally {
      setLoading(false);
    }
  }, [page, limit, colors.accentRed]);

  const fetchCategories = useCallback(async () => {
    try {
      const response = await api.get('/catalog/categories/public');
      setCategories((response.data.categories || []).map(normalizeCategory));
    } catch (error) {
      console.error('Error fetching categories:', error);
      toast.error(t('failedLoadCategories', 'Failed to load categories'), {
        style: { backgroundColor: colors.accentRed, color: 'white' }
      });
    }
  }, [colors.accentRed]);

  const getProduct = useCallback(async (id: string): Promise<Product | null> => {
    try {
      const response = await api.get(`/products/me/${id}`);
      return response.data.product ? normalizeProduct(response.data.product) : null;
    } catch (error) {
      console.error('Error fetching product:', error);
      toast.error(t('failedLoadProduct', 'Failed to load product'), {
        style: { backgroundColor: colors.accentRed, color: 'white' }
      });
      return null;
    }
  }, [colors.accentRed]);

  const createProduct = async (data: ProductFormData): Promise<Product | null> => {
    setSaving(true);
    try {
      const payload = {
        ...data,
        imageUrls: data.imageUrls || [],
      };

      const response = await api.post('/products/me', payload);

      toast.success(t('productCreatedSuccess', 'Product created successfully'), {
        style: { backgroundColor: colors.accentGreen, color: 'white' }
      });

      await fetchProducts();
      return response.data.product ? normalizeProduct(response.data.product) : null;
    } catch (error: any) {
      toast.error(error.response?.data?.message || error.message || t('failedCreateProduct', 'Failed to create product'), {
        style: { backgroundColor: colors.accentRed, color: 'white' }
      });
      return null;
    } finally {
      setSaving(false);
    }
  };

  const updateProduct = async (id: string, data: Partial<ProductFormData>): Promise<Product | null> => {
    setSaving(true);
    try {
      const payload = {
        ...data,
        imageUrls: data.imageUrls || [],
      };

      const response = await api.patch(`/products/me/${id}`, payload);

      toast.success(t('productUpdatedSuccess', 'Product updated successfully'), {
        style: { backgroundColor: colors.accentGreen, color: 'white' }
      });

      await fetchProducts();
      return response.data.product ? normalizeProduct(response.data.product) : null;
    } catch (error: any) {
      toast.error(error.response?.data?.message || error.message || t('failedUpdateProduct', 'Failed to update product'), {
        style: { backgroundColor: colors.accentRed, color: 'white' }
      });
      return null;
    } finally {
      setSaving(false);
    }
  };

  const deleteProduct = async (id: string): Promise<boolean> => {
    if (!window.confirm(t('deleteConfirmProduct', 'Are you sure you want to delete this product?'))) {
      return false;
    }

    try {
      await api.delete(`/products/me/${id}`);
      toast.success(t('productDeletedSuccess', 'Product deleted successfully'), {
        style: { backgroundColor: colors.accentGreen, color: 'white' }
      });
      await fetchProducts();
      return true;
    } catch (error: any) {
      toast.error(error.message || t('failedDeleteProduct', 'Failed to delete product'), {
        style: { backgroundColor: colors.accentRed, color: 'white' }
      });
      return false;
    }
  };

  const submitProduct = async (id: string): Promise<boolean> => {
    try {
      await api.post(`/products/me/${id}/submit`);
      toast.success(t('productSubmittedSuccess', 'Product submitted for approval'), {
        style: { backgroundColor: colors.accentGreen, color: 'white' }
      });
      await fetchProducts();
      return true;
    } catch (error: any) {
      toast.error(error.message || t('failedSubmitProduct', 'Failed to submit product'), {
        style: { backgroundColor: colors.accentRed, color: 'white' }
      });
      return false;
    }
  };

  const requestHotProduct = async (id: string): Promise<boolean> => {
    try {
      await api.post(`/products/me/${id}/hot-request`);
      toast.success(t('hotProductRequestedSuccess', 'Hot product request sent to admin'), {
        style: { backgroundColor: colors.accentGreen, color: 'white' }
      });
      await fetchProducts();
      return true;
    } catch (error: any) {
      toast.error(error.response?.data?.message || error.message || t('failedHotProductRequest', 'Failed to request hot product'), {
        style: { backgroundColor: colors.accentRed, color: 'white' }
      });
      return false;
    }
  };

  const uploadProductImage = async (file: File): Promise<string | null> => {
    const formData = new FormData();
    formData.append('productImage', file);

    try {
      const response = await api.post('/products/me/images', formData);

      toast.success(t('imageUploadedSuccess', 'Image uploaded successfully'), {
        style: { backgroundColor: colors.accentGreen, color: 'white' }
      });

      const imageUrl = resolveMediaUrl(response.data.imageUrl);
      return imageUrl || null;
    } catch (error: any) {
      toast.error(error.response?.data?.message || error.message || t('failedUploadImage', 'Failed to upload image'), {
        style: { backgroundColor: colors.accentRed, color: 'white' }
      });
      return null;
    }
  };

  useEffect(() => {
    fetchProducts();
    fetchCategories();
  }, [fetchProducts, fetchCategories, language]);

  return {
    products,
    loading,
    saving,
    total,
    page,
    limit,
    categories,
    fetchProducts,
    getProduct,
    createProduct,
    updateProduct,
    deleteProduct,
    submitProduct,
    requestHotProduct,
    uploadProductImage,
  };
};
