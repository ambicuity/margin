import { describe, expect, it } from 'vitest';
import { splitImages } from './importFiles';

describe('Insert Image with other files picked', () => {
  it('keeps the images and names the first file that is not one', () => {
    expect(splitImages(['/a/photo.JPG', '/a/notes.pdf', '/a/b.png', '/a/x.doc'])).toEqual({ images: ['/a/photo.JPG', '/a/b.png'], notImage: 'notes.pdf' });
    expect(splitImages(['/a/b.webp'])).toEqual({ images: ['/a/b.webp'], notImage: null });
  });
});
