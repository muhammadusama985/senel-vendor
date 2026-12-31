import React, { useState, useEffect, useRef } from 'react';
import { useTheme } from '../../../context/ThemeContext';
import { ProductFormData, Category } from '../../../types/product';
import { PriceTierEditor } from './PriceTierEditor';
import { VariantEditor } from './VariantEditor';
import { ImageUpload } from '../../../components/common/ImageUpload';
import { RichTextEditor } from './RichTextEditor';
import { useI18n } from '../../../context/I18nContext';
import { RequestCategoryModal } from '../../../components/common/RequestCategoryModal';
import api from '../../../api/client';
import toast from 'react-hot-toast';
import { resolveMediaUrl } from '../../../utils/media';
import { useLocationOptions } from '../../../hooks/useLocationOptions';

interface ProductFormProps {
  initialData?: Partial<ProductFormData>;
  categories: Category[];
  onSubmit: (data: ProductFormData) => Promise<void>;
  isSubmitting: boolean;
  uploadProductImage?: (file: File) => Promise<string | null>;
}

export const ProductForm: React.FC<ProductFormProps> = ({
  initialData,
  categories,
  onSubmit,
  isSubmitting,
  uploadProductImage,
}) => {
  const { colors } = useTheme();
  const { t } = useI18n();

  const [formData, setFormData] = useState<ProductFormData>({
    title: '',
    titleML: { en: '', de: '', tr: '' },
    description: '',
    descriptionImages: [],
    categoryId: '',
    attributeSetId: '',
    country: '',
    currency: 'EUR',
    // Default to 0 so the inputs render empty (state stays as a number
    // for the backend contract; the "|| ''" trick in the inputs blanks
    // the field at first paint until the vendor types a value).
    moq: 0,
    priceTiers: [{ minQty: 0, unitPrice: 0 }],
    baseCombination: '',
    combinationOffsets: {},
    minEffectiveUnitPrice: 0.01,
    hasVariants: false,
    stockQty: 0,
    variants: [],
    imageUrls: [],
    trackInventory: true,
    lowStockThreshold: 5,
    requiresManualShipping: false,
    lengthCm: 0,
    widthCm: 0,
    heightCm: 0,
    ...initialData,
  });

  const { countries } = useLocationOptions(formData.country ?? '', false);

  const [uploading, setUploading] = useState(false);
  const [showRequestCategoryModal, setShowRequestCategoryModal] = useState(false);

  // ----- Description image upload (vendor side) -----
  // The image upload here is fully standalone: it is NOT coupled with the
  // rich text editor. Images are saved into `formData.descriptionImages`
  // and rendered as a clear preview grid UNDER the rich text editor so the
  // vendor can see which images have been attached to the description.
  const descriptionImageFileRef = useRef<HTMLInputElement | null>(null);
  const [uploadingDescImg, setUploadingDescImg] = useState(false);

  const handleDescriptionImageChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setUploadingDescImg(true);
    try {
      // Upload each file sequentially and append the returned URL to
      // the descriptionImages array. The preview grid under the rich
      // text editor will display them immediately.
      const uploadedUrls: string[] = [];
      for (const f of files) {
        const fd = new FormData();
        fd.append('attachment', f);
        const r = await api.post('/attachments/upload', fd);
        const url: string = r.data?.url;
        if (url) uploadedUrls.push(url);
      }
      if (uploadedUrls.length) {
        setFormData((prev) => ({
          ...prev,
          descriptionImages: [...(prev.descriptionImages ?? []), ...uploadedUrls],
        }));
      }
    } catch (err: any) {
      console.error('Image upload failed:', err.response?.data?.message || err.message);
    } finally {
      setUploadingDescImg(false);
      if (descriptionImageFileRef.current) descriptionImageFileRef.current.value = '';
    }
  };

  const removeDescriptionImage = (url: string) => {
    setFormData((prev) => ({
      ...prev,
      descriptionImages: (prev.descriptionImages ?? []).filter((u) => u !== url),
    }));
  };
  useEffect(() => {
    if (initialData) {
      // The backend stores description images as `descriptionImagesML.en`
      // (per-language array). Mirror that into the single `descriptionImages`
      // array the vendor form uses, so previously uploaded images still
      // appear in the preview grid after the form is re-opened for editing.
      const incoming: any = initialData;
      const descriptionImages: string[] =
        (Array.isArray(incoming.descriptionImages) && incoming.descriptionImages) ||
        (Array.isArray(incoming.descriptionImagesML?.en) && incoming.descriptionImagesML.en) ||
        [];
      const incomingTitleML = {
        en: incoming.titleML?.en || incoming.title || '',
        de: incoming.titleML?.de || '',
        tr: incoming.titleML?.tr || '',
      };
      setFormData(prev => ({
        ...prev,
        ...incoming,
        title: incomingTitleML.en,
        titleML: incomingTitleML,
        descriptionImages,
      }));
    }
  }, [initialData]);

  useEffect(() => {
    console.log('📝 Form data updated:', {
      title: formData.title,
      imageUrls: formData.imageUrls,
      imageUrlsCount: formData.imageUrls.length
    });
  }, [formData]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;

    if (type === 'checkbox') {
      const checked = (e.target as HTMLInputElement).checked;
      setFormData(prev => ({ ...prev, [name]: checked }));
    } else {
      setFormData(prev => ({ ...prev, [name]: value }));
    }
  };

  const handleNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    const cleaned = value.replace(/^0+(?=\d)/, '');
    const numericValue = cleaned === '' ? 0 : (parseFloat(cleaned) || 0);
    setFormData(prev => {
      if (name === 'stockQty') {
        if (prev.hasVariants) {
          // For variant products the main stockQty represents the OVERALL
          // inventory (= sum of per-option stocks). Do NOT overwrite each
          // variant's stockQty here — they are edited individually in the
          // VariantEditor. We still record the value so the form stays
          // consistent if the vendor toggles off "hasVariants" later.
          return { ...prev, stockQty: numericValue };
        }
        return { ...prev, stockQty: numericValue };
      }
      return { ...prev, [name]: numericValue };
    });
  };

  const handleImageUpload = async (file: File) => {
    if (!uploadProductImage) {
      console.error('uploadProductImage function not provided');
      alert(t('failedUploadImage'));
      return;
    }

    setUploading(true);
    try {
      const imageUrl = await uploadProductImage(file);

      if (imageUrl) {
        setFormData((prev) => ({
          ...prev,
          imageUrls: prev.imageUrls.includes(imageUrl) ? prev.imageUrls : [...prev.imageUrls, imageUrl],
        }));
      }
    } catch (error) {
      console.error('Upload failed:', error);
      alert(t('failedUploadImage'));
    } finally {
      setUploading(false);
    }
  };

  const removeImage = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      imageUrls: prev.imageUrls.filter((_, i) => i !== index),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.title.trim()) {
      alert('Please enter a product title.');
      return;
    }
    if (!formData.categoryId) {
      alert('Please select a category.');
      return;
    }
    if (!formData.moq || Number(formData.moq) < 1) {
      alert('Please enter a minimum order quantity (MOQ).');
      return;
    }
    if (!formData.imageUrls.length) {
      alert('Please upload at least one product image.');
      return;
    }

    const sortedTiers = [...formData.priceTiers].sort((a, b) => a.minQty - b.minQty);
    if (sortedTiers.some((tier) => tier.minQty < 1 || tier.unitPrice < 0)) {
      alert(t('failedUpdateProduct', 'Each price tier must have a valid minimum quantity and unit price.'));
      return;
    }
    // Every tier's minQty must be at least the product MOQ (any tier whose
    // minQty is below MOQ would mean the customer can never order the
    // advertised bulk quantity at that price).
    if (formData.moq > 0 && sortedTiers.some((tier) => tier.minQty > 0 && tier.minQty < formData.moq)) {
      alert('Each price tier minimum quantity must be at or above the MOQ (' + formData.moq + ' units).');
      return;
    }

    // Sequential ordering rules for the tiers (left to right after sort):
    //  1. The lowest tier (sorted first) must have minQty equal to the
    //     product MOQ — this is the entry point the customer can reach.
    //  2. Every subsequent tier must have a strictly larger minQty than
    //     the previous one, so the ladder never overlaps and the customer
    //     always moves "up" into the next price break.
    if (formData.moq > 0 && sortedTiers.length > 0) {
      const firstTier = sortedTiers[0];
      if (firstTier.minQty !== formData.moq) {
        alert('The first price tier minimum quantity must be exactly the MOQ (' + formData.moq + ' units).');
        return;
      }
      for (let i = 1; i < sortedTiers.length; i++) {
        if (sortedTiers[i].minQty <= sortedTiers[i - 1].minQty) {
          alert('Each price tier must have a higher minimum quantity than the one before it.');
          return;
        }
      }
    }

    const duplicateTierQty = sortedTiers.find((tier, index) => index > 0 && tier.minQty === sortedTiers[index - 1].minQty);
    if (duplicateTierQty) {
      alert(`${t('pricingTiersLabel')}: ${duplicateTierQty.minQty}`);
      return;
    }

    if (formData.hasVariants) {
      if (!formData.variants?.length) {
        alert(t('attributesOptionsHelp'));
        return;
      }

      const normalizedSkus = formData.variants.map((variant) => variant.sku.trim().toUpperCase());
      if (normalizedSkus.some((sku) => !sku)) {
        alert(`SKU ${t('descriptionLabel').toLowerCase()}`);
        return;
      }

      if (new Set(normalizedSkus).size !== normalizedSkus.length) {
        alert('SKU must be unique.');
        return;
      }

      const hasInvalidAttributes = formData.variants.some((variant) =>
        Object.entries(variant.attributes || {}).some(([key, value]) => !String(key || '').trim() || !String(value || '').trim())
      );
      if (hasInvalidAttributes) {
        alert('Please enter all values.');
        return;
      }
    }

    if ([formData.lengthCm, formData.widthCm, formData.heightCm].some((value) => Number(value || 0) < 0)) {
      alert(t('failedUpdateProduct', 'Product dimensions cannot be negative.'));
      return;
    }

    // For variant products, the vendor configures stock PER COMBINATION in
    // the composer. The product-level stockQty is therefore auto-summed
    // from those combination stocks so the backend / product list never
    // shows a stale number.
    const variantStockSum = (formData.variants || []).reduce(
      (sum: number, v: any) => sum + (Number(v.stockQty) || 0),
      0,
    );
    const submittedStockQty = formData.hasVariants
      ? variantStockSum
      : Number(formData.stockQty) || 0;

    const titleML = {
      en: (formData.titleML?.en || formData.title || '').trim(),
      de: (formData.titleML?.de || '').trim(),
      tr: (formData.titleML?.tr || '').trim(),
    };
    await onSubmit({
      ...formData,
      title: titleML.en || formData.title,
      titleML,
      stockQty: submittedStockQty,
      // Stock is owned by the per-combination variant entries the composer
      // produces; for non-variant products stockQty on the variant is
      // unused (variants array is empty in that case).
      variants: formData.hasVariants
        ? (formData.variants || []).map((variant) => ({
            ...variant,
            stockQty: Number(variant.stockQty) || 0,
          }))
        : formData.variants,
      imageUrls: [...formData.imageUrls],
    });
  };

  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '0.75rem',
    border: `1px solid ${colors.border}`,
    borderRadius: '8px',
    backgroundColor: colors.inputBg,
    color: colors.text,
  };

  return (
    <form onSubmit={handleSubmit}>
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '2rem' }}>
        <div>
          <div style={{ marginBottom: '2rem' }}>
          <h3 style={{ color: colors.text, marginBottom: '1rem' }}>{t('basicInformation')}</h3>

            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: '0.75rem', marginBottom: '1rem' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '0.5rem', color: colors.text }}>
                  {t('product')} {t('titleLabel')} (EN) *
                </label>
                <input
                  type="text"
                  name="title"
                  value={formData.titleML?.en ?? formData.title}
                  onChange={(e) => {
                    const val = e.target.value;
                    setFormData((prev) => ({
                      ...prev,
                      title: val,
                      titleML: { en: val, de: prev.titleML?.de || '', tr: prev.titleML?.tr || '' },
                    }));
                  }}
                  style={inputStyle}
                />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '0.5rem', color: colors.text }}>
                  {t('titleLabel')} (DE)
                </label>
                <input
                  type="text"
                  value={formData.titleML?.de || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    setFormData((prev) => ({
                      ...prev,
                      titleML: { en: prev.titleML?.en || prev.title || '', de: val, tr: prev.titleML?.tr || '' },
                    }));
                  }}
                  placeholder="Deutsch"
                  style={inputStyle}
                />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '0.5rem', color: colors.text }}>
                  {t('titleLabel')} (TR)
                </label>
                <input
                  type="text"
                  value={formData.titleML?.tr || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    setFormData((prev) => ({
                      ...prev,
                      titleML: { en: prev.titleML?.en || prev.title || '', de: prev.titleML?.de || '', tr: val },
                    }));
                  }}
                  placeholder="Türkçe"
                  style={inputStyle}
                />
              </div>
            </div>

            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'block', marginBottom: '0.5rem', color: colors.text }}>
                {t('descriptionLabel')}
              </label>
              {/* Description rich text editor -- ONLY used for text formatting.
                  Description images are managed OUTSIDE the rich text editor */}
              <RichTextEditor
                value={formData.description}
                onChange={(next) => setFormData((prev) => ({ ...prev, description: next }))}
                rows={5}
                placeholder=""
              />
              <div style={{ marginTop: '0.75rem' }}>
                <input
                  ref={descriptionImageFileRef}
                  type="file"
                  accept="image/*"
                  multiple
                  style={{ display: 'none' }}
                  onChange={handleDescriptionImageChange}
                  disabled={uploadingDescImg}
                />
                <button
                  type="button"
                  onClick={() => descriptionImageFileRef.current?.click()}
                  disabled={uploadingDescImg}
                  style={{
                    padding: '0.35rem 0.75rem',
                    border: `1px solid ${colors.border}`,
                    borderRadius: 6,
                    background: colors.cardBg,
                    color: colors.text,
                    cursor: uploadingDescImg ? 'wait' : 'pointer',
                    fontSize: '0.85rem',
                  }}
                >
                  {uploadingDescImg ? 'Uploading...' : 'Upload description images'}
                </button>
                <p style={{ margin: '0.35rem 0 0', fontSize: '0.8rem', color: colors.textMuted }}>
                  Optional: images uploaded here appear in the product description section, separate from the main product gallery.
                </p>
              </div>
              {/* Standalone description image preview grid (NOT inside the
                  rich text editor). Each tile shows which image is attached
                  to the description, with a remove button. */}
              {(formData.descriptionImages ?? []).length > 0 && (
                <div
                  style={{
                    marginTop: '0.75rem',
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))',
                    gap: '0.5rem',
                  }}
                >
                  {(formData.descriptionImages ?? []).map((url, idx) => (
                    <div
                      key={`desc-img-${idx}-${url}`}
                      style={{
                        position: 'relative',
                        border: `1px solid ${colors.border}`,
                        borderRadius: 6,
                        overflow: 'hidden',
                        background: colors.inputBg,
                      }}
                    >
                      <img
                        src={resolveMediaUrl(url) || url}
                        alt={`Description ${idx + 1}`}
                        style={{ width: '100%', height: 90, objectFit: 'cover', display: 'block' }}
                      />
                      <button
                        type="button"
                        aria-label="Remove description image"
                        onClick={() => removeDescriptionImage(url)}
                        style={{
                          position: 'absolute',
                          top: 4,
                          right: 4,
                          background: colors.buttonGradient,
                          color: '#ffffff',
                          border: 'none',
                          borderRadius: '50%',
                          width: 22,
                          height: 22,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '0.85rem',
                          lineHeight: 1,
                        }}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '0.5rem', color: colors.text }}>
                  {t('category')} *
                </label>
                <select
                  name="categoryId"
                  value={formData.categoryId}
                  onChange={handleChange}
                  style={inputStyle}
                >
                  <option value="" style={{ color: colors.text }}>{t('category')} *</option>
                  {categories.map(cat => (
                    <option key={cat._id} value={cat._id} style={{ color: colors.text }}>
                      {cat.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setShowRequestCategoryModal(true)}
                  style={{
                    marginTop: '0.4rem',
                    padding: 0,
                    background: 'none',
                    border: 'none',
                    color: colors.accentGold,
                    cursor: 'pointer',
                    fontSize: '0.85rem',
                    textDecoration: 'underline',
                    textAlign: 'left',
                  }}
                >
                  Don't see your category? Request a new one.
                </button>
              </div>

              <div>
                <label style={{ display: 'block', marginBottom: '0.5rem', color: colors.text }}>
                  {t('countryLabel')}
                </label>
                <select
                  name="country"
                  value={formData.country}
                  onChange={handleChange}
                  style={inputStyle}
                >
                  <option value="">{t('selectCountry', 'Select country')}</option>
                  {countries.map((country) => (
                    <option key={country.isoCode} value={country.name}>
                      {country.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div style={{ marginTop: '1rem', width: '260px' }}>
              <label style={{ display: 'block', marginBottom: '0.5rem', color: colors.text }}>
                {t('currencyLabel')}
              </label>
              <select
                name="currency"
                value={formData.currency || 'EUR'}
                onChange={handleChange}
                style={inputStyle}
              >
                <option value="EUR" style={{ color: colors.text }}>EUR (Euro)</option>
                <option value="TRY" style={{ color: colors.text }}>TRY (Turkish Lira)</option>
                <option value="USD" style={{ color: colors.text }}>USD (US Dollar)</option>
              </select>
            </div>
          </div>

          <div style={{ marginBottom: '2rem' }}>
            <h3 style={{ color: colors.text, marginBottom: '1rem' }}>{t('pricingTiersLabel')} & {t('moqLabel')}</h3>

            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'block', marginBottom: '0.5rem', color: colors.text }}>
                {t('minimumOrderQuantity')} ({t('moqLabel')}) *
              </label>
              <input
                type="number"
                inputMode="numeric"
                name="moq"
                value={formData.moq || ''}
                placeholder="Enter MOQ"
                onChange={handleNumberChange}
                min="1"
                style={{
                  ...inputStyle,
                  width: '200px',
                }}
              />
            </div>

            <PriceTierEditor
              tiers={formData.priceTiers}
              onChange={(tiers) => setFormData(prev => ({ ...prev, priceTiers: tiers }))}
              moq={formData.moq}
            />
          </div>

          <div style={{ marginBottom: '2rem' }}>
            <h3 style={{ color: colors.text, marginBottom: '1rem' }}>{t('trackInventory')}</h3>

            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: colors.text }}>
                <input
                  type="checkbox"
                  name="hasVariants"
                  checked={formData.hasVariants}
                  onChange={handleChange}
                />
                {t('attributesOptions')}
              </label>
            </div>

            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: colors.text }}>
                <input
                  type="checkbox"
                  name="trackInventory"
                  checked={Boolean(formData.trackInventory)}
                  onChange={handleChange}
                />
                {t('trackInventoryForProduct')}
              </label>
            </div>

            <div>
              <label style={{ display: 'block', marginBottom: '0.5rem', color: colors.text }}>
                {formData.hasVariants
                  ? t('overallStockLabel', 'Overall stock (sum of all options)')
                  : `${t('stockLabel')} ${t('qtyShort')}`}
              </label>
              {formData.hasVariants ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <input
                    type="number"
                    value={(formData.variants || []).reduce(
                      (sum: number, v: any) => sum + (Number(v.stockQty) || 0),
                      0
                    )}
                    readOnly
                    style={{
                      ...inputStyle,
                      width: '200px',
                      opacity: 0.7,
                      cursor: 'not-allowed',
                    }}
                  />
                  <span style={{ color: colors.textMuted, fontSize: '0.85rem' }}>
                    {t('overallStockHint', 'Auto-summed from each combination below')}
                  </span>
                </div>
              ) : (
                <input
                  type="number"
                  inputMode="numeric"
                  name="stockQty"
                  value={formData.stockQty || ''}
                  placeholder="Enter stock"
                  onChange={handleNumberChange}
                  min="0"
                  style={{
                    ...inputStyle,
                    width: '200px',
                  }}
                />
              )}
            </div>

            {formData.hasVariants ? (
              <VariantEditor
                variants={formData.variants || []}
                onChange={(variants) => setFormData(prev => ({ ...prev, variants }))}
                uploadImage={uploadProductImage}
                baseCombination={(formData as any).baseCombination}
                onBaseCombinationChange={(v) => setFormData(prev => ({ ...prev, baseCombination: v }))}
                combinationOffsets={(formData as any).combinationOffsets}
                onCombinationOffsetsChange={(v: Record<string, number> | ((prev: Record<string, number>) => Record<string, number>)) =>
                  setFormData((prev) => ({
                    ...prev,
                    combinationOffsets:
                      typeof v === 'function' ? v(prev.combinationOffsets ?? {}) : v,
                  }))
                }
                minEffectiveUnitPrice={(formData as any).minEffectiveUnitPrice}
                priceTiers={formData.priceTiers}
              />
            ) : null}

            {formData.trackInventory && (
              <div style={{ marginTop: '1rem' }}>
                <label style={{ display: 'block', marginBottom: '0.5rem', color: colors.text }}>
                  {t('lowStock')}
                </label>
                <input
                  type="number"
                  name="lowStockThreshold"
                  value={formData.lowStockThreshold ?? 5}
                  onChange={handleNumberChange}
                  min="0"
                  style={{
                    ...inputStyle,
                    width: '200px',
                  }}
                />
                <div style={{ marginTop: '0.35rem', color: colors.textMuted, fontSize: '0.85rem' }}>
                  {t('lowStock')} threshold
                </div>
              </div>
            )}
          </div>

          <div style={{ marginBottom: '2rem' }}>
            <h3 style={{ color: colors.text, marginBottom: '1rem' }}>{t('shipping')}</h3>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '0.5rem', color: colors.text }}>
                  {t('dimensions')} - Length (cm)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  name="lengthCm"
                  value={formData.lengthCm || ''}
                  placeholder="Enter length"
                  onChange={handleNumberChange}
                  min="0"
                  step="0.01"
                  style={inputStyle}
                />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '0.5rem', color: colors.text }}>
                  {t('dimensions')} - Width (cm)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  name="widthCm"
                  value={formData.widthCm || ''}
                  placeholder="Enter width"
                  onChange={handleNumberChange}
                  min="0"
                  step="0.01"
                  style={inputStyle}
                />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '0.5rem', color: colors.text }}>
                  Height (cm)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  name="heightCm"
                  value={formData.heightCm || ''}
                  placeholder="Enter height"
                  onChange={handleNumberChange}
                  min="0"
                  step="0.01"
                  style={inputStyle}
                />
              </div>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: colors.text }}>
              <input
                type="checkbox"
                name="requiresManualShipping"
                checked={formData.requiresManualShipping}
                onChange={handleChange}
              />
              {t('manualQuoteRequired')}
            </label>
          </div>
        </div>

        <div>
          <div
            style={{
              background: colors.cardBg,
              borderRadius: '8px',
              padding: '1.5rem',
              position: 'sticky',
              top: '2rem',
              border: `1px solid ${colors.border}`,
            }}
          >
            <h3 style={{ color: colors.text, marginBottom: '1rem' }}>Main Product Images</h3>

            <div
  style={{
    backgroundColor: colors.inputBg,
    border: `1px solid ${colors.border}`,
    borderRadius: '8px',
    padding: '0.75rem',
  }}
>
  <ImageUpload
    onImageUpload={handleImageUpload}
    label={uploading ? t('uploadingLabel') : 'Upload Images'}
    uploading={uploading}
    multiple
  />
</div>

            <div
              style={{
                marginTop: '1rem',
                padding: '0.5rem',
                backgroundColor: colors.inputBg,
                borderRadius: '4px',
                fontSize: '0.8rem',
                color: colors.text,
              }}
            >
            <strong>Uploaded Images: {formData.imageUrls.length}</strong>
            </div>

            {formData.imageUrls.length > 0 && (
              <div style={{ marginTop: '1rem' }}>
                {formData.imageUrls.map((url, index) => (
                  <div
                    key={index}
                    style={{
                      position: 'relative',
                      marginBottom: '0.5rem',
                      border: `1px solid ${colors.border}`,
                      borderRadius: '4px',
                      overflow: 'hidden',
                    }}
                  >
                    <img
                      src={url}
                      alt={`Product ${index + 1}`}
                      style={{ width: '100%', height: '100px', objectFit: 'cover' }}
                    />
                    <button
                      type="button"
                      onClick={() => removeImage(index)}
                      style={{
                        position: 'absolute',
                        top: '5px',
                        right: '5px',
                        background: colors.buttonGradient,
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: '50%',
                        width: '24px',
                        height: '24px',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <div style={{ marginTop: '2rem', textAlign: 'right' }}>
        <button
          type="submit"
          disabled={isSubmitting || uploading}
          style={{
            background: colors.buttonGradient,
            color: '#ffffff',
            border: 'none',
            borderRadius: '8px',
            padding: '1rem 3rem',
            fontSize: '1rem',
            fontWeight: 'bold',
            cursor: (isSubmitting || uploading) ? 'not-allowed' : 'pointer',
            opacity: (isSubmitting || uploading) ? 0.7 : 1,
          }}
        >
          {isSubmitting ? t('savingLabel') : uploading ? t('uploadingLabel') : `${t('saveChanges')} ${t('product')}`}
        </button>
      </div>
    

        <RequestCategoryModal
          open={showRequestCategoryModal}
          onClose={() => setShowRequestCategoryModal(false)}
        />
</form>
  );
};
