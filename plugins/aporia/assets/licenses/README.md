# Visual authoring dependencies

The distributed browser and server bundles include these packages:

| Package                       | Version | License                    |
| ----------------------------- | ------- | -------------------------- |
| `@mathjax/src`                | 4.1.3   | Apache-2.0                 |
| `@mathjax/mathjax-newcm-font` | 4.1.3   | Apache-2.0                 |
| `svgpath`                     | 2.6.0   | MIT                        |
| `saxes`                       | 6.0.0   | ISC, with upstream notices |
| `three`                       | 0.186.1 | MIT                        |

The license texts are included beside this file. The MathJax packages use the
included Apache-2.0 license; their original package metadata and source notices
remain authoritative. `svgpath.txt`, `saxes.txt` and `three.txt` preserve the
respective upstream notices. `pngjs.txt` and `jpeg-js.txt` retain raster codec notices. Other bundled dependency notices are retained by
the bundler and their packaged distributions.

Aporia's stage implementation is original browser code. ManimGL was consulted
as a behavioral reference; its Python engine and source are not distributed.
