# Primitive text-frame
Used in scenes.annotated_source (Annotated text): A text, a quotation or a ticket that must be read closely.
Catalog metadata: property descriptions, nested schemas, bindings and examples. This is not a complete scene spec; place an instance under primitives and follow its frame requirements.
```json
{
  "a11y": {
    "describe": "Text of {text.length} characters",
    "verifiedWith": []
  },
  "bindable": [],
  "degradesTo": null,
  "derived": {},
  "description": "Plain text block frame for annotated-text; spans addressed by character offsets.",
  "example": {
    "id": "tf",
    "lang": "es",
    "text": "El gato duerme",
    "type": "text-frame"
  },
  "factual": [
    "text"
  ],
  "family": "frame",
  "frame": "self",
  "frames": [
    "self"
  ],
  "props": {
    "lang": {
      "type": "string"
    },
    "text": {
      "maxLength": 4000,
      "type": "string"
    }
  },
  "renderer": "svg",
  "status": "experimental",
  "tags": [
    "textual",
    "discrete"
  ],
  "type": "text-frame",
  "version": 1
}
```
