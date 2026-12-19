import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { Controller, type Resolver, useForm } from 'react-hook-form';
import { z } from 'zod';

import { getProductCategoriesOptions } from '@/api/@tanstack/react-query.gen';
import { createProduct, updateProduct } from '@/api/sdk.gen';
import type { ProductCreate, ProductResponse } from '@/api/types.gen';
import { zProductCreate } from '@/api/zod.gen';
import { FormField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { errorMessage } from '@/lib/api';
import { categoryPaths } from '@/lib/categories';
import { parseQuantity, plainNumber } from '@/lib/money';
import { BY_CATEGORY_QUERIES, invalidate, PRODUCT_QUERIES } from '@/lib/queries';
import { describeIssue, zQuantityInput } from '@/lib/validation';

interface ProductDialogProps {
  /** The product to edit; without one, the dialog creates a product. */
  product?: ProductResponse;
  /** The button that opens the dialog. */
  trigger: ReactNode;
}

/** Creates or edits a product: its name, category, package and barcode. */
export function ProductDialog({ product, trigger }: ProductDialogProps) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{product ? 'Edit product' : 'New product'}</DialogTitle>
          <DialogDescription>
            Something you buy, in one size of package: Milk 1 L and Milk 0.5 L are two products.
          </DialogDescription>
        </DialogHeader>
        {/* The dialog's content is mounted anew each time it opens, so the form starts afresh. */}
        <ProductForm
          product={product}
          onSaved={() => {
            setOpen(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

/** The form's fields. The category select holds its id as a string, as select elements do. */
interface ProductFormValues {
  name: string;
  category: string;
  size: string;
  unit: string;
  /** Empty for a product without one. */
  barcode: string;
  note: string;
}

const productSchema = z.object({
  name: zProductCreate.shape.name,
  category: z.string().min(1),
  size: zQuantityInput,
  unit: zProductCreate.shape.unit,
  // Required here, as the field is always there; the API allows leaving it out.
  note: zProductCreate.shape.note.unwrap().unwrap(),
});

/** The barcode is checked only when there is one. */
const resolver: Resolver<ProductFormValues> = (values, context, options) =>
  zodResolver(
    productSchema.extend({
      barcode: values.barcode.trim() === '' ? z.string() : zProductCreate.shape.barcode.unwrap(),
    }),
    { error: describeIssue },
  )(values, context, options);

interface ProductFormProps {
  product: ProductResponse | undefined;
  onSaved: () => void;
}

function ProductForm({ product, onSaved }: ProductFormProps) {
  const queryClient = useQueryClient();
  const { data: categories } = useSuspenseQuery({
    ...getProductCategoriesOptions(),
    select: categoryPaths,
  });
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<ProductFormValues>({
    resolver,
    defaultValues: product
      ? {
          name: product.name,
          category: String(product.product_category_id),
          size: plainNumber(product.package_size),
          unit: product.unit,
          barcode: product.barcode ?? '',
          note: product.note,
        }
      : {
          name: '',
          category: categories[0] ? String(categories[0].id) : '',
          size: '1',
          unit: 'pcs',
          barcode: '',
          note: '',
        },
  });
  const save = useMutation({
    mutationFn: async (values: ProductFormValues) => {
      const barcode = values.barcode.trim();
      const body: ProductCreate = {
        name: values.name.trim(),
        product_category_id: Number(values.category),
        package_size: parseQuantity(values.size),
        unit: values.unit.trim(),
        barcode: barcode === '' ? null : barcode,
        note: values.note,
      };
      const { data } = product
        ? await updateProduct({ path: { product_id: product.id }, body, throwOnError: true })
        : await createProduct({ body, throwOnError: true });
      return data;
    },
    // The list shows the change by the time the dialog closes; a product that changes category
    // changes what the expenses in a category are.
    onSuccess: async () => {
      await invalidate(queryClient, [...PRODUCT_QUERIES, ...BY_CATEGORY_QUERIES]);
      onSaved();
    },
  });

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(event) => {
        void handleSubmit((values) => {
          save.mutate(values);
        })(event);
      }}
    >
      <FormField label="Name" error={errors.name?.message}>
        {(controlProps) => <Input {...controlProps} {...register('name')} />}
      </FormField>
      <FormField label="Category" error={errors.category?.message}>
        {(controlProps) => (
          <Controller
            control={control}
            name="category"
            render={({ field }) => (
              <NativeSelect {...controlProps} {...field}>
                {categories.map(({ id, path }) => (
                  <NativeSelectOption key={id} value={String(id)}>
                    {path}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            )}
          />
        )}
      </FormField>
      <div className="grid grid-cols-2 gap-4">
        <FormField
          label="Package size"
          hint="How many units a package holds."
          error={errors.size?.message}
        >
          {(controlProps) => (
            <Input inputMode="decimal" autoComplete="off" {...controlProps} {...register('size')} />
          )}
        </FormField>
        <FormField label="Unit" hint="Such as L, kg or pcs." error={errors.unit?.message}>
          {(controlProps) => <Input autoComplete="off" {...controlProps} {...register('unit')} />}
        </FormField>
      </div>
      <FormField
        label="Barcode"
        hint="Optional; the expense form finds a product by it."
        error={errors.barcode?.message}
      >
        {(controlProps) => (
          <Input
            inputMode="numeric"
            autoComplete="off"
            {...controlProps}
            {...register('barcode')}
          />
        )}
      </FormField>
      <FormField label="Note" error={errors.note?.message}>
        {(controlProps) => <Textarea {...controlProps} {...register('note')} />}
      </FormField>
      {save.error && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(save.error)}
        </p>
      )}
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={save.isPending}>
          {product ? 'Save' : 'Create product'}
        </Button>
      </DialogFooter>
    </form>
  );
}
