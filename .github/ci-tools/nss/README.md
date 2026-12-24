# Ubuntu NSS tools for CI (amd64)

The unmodified Ubuntu Noble `libnss3-tools` package, version `2:3.98-1ubuntu0.2`, supplies `certutil` to the Linux CI job. The DEB is not installed system-wide or included in the product or installer. Its SHA-256 is `e5b42390b02c21851bc04e9557ec48539a913f9b09637220c4b1db0d1386b3fb`.

## Obtaining the corresponding source

The MPL-covered source is available under [MPL 2.0](MPL-2.0); see the [unchanged Ubuntu package copyright notices](copyright) for other applicable licenses. For the exact Ubuntu `nss` source package (including its distribution patches), download these three files into one directory:

- [Source descriptor, with archive checksums](https://launchpadlibrarian.net/865532816/nss_3.98-1ubuntu0.2.dsc) — SHA-256 `080cff397c3452cf10891781596ec6d9baf3c0ee4751f2a73685e8dd48d3d185`.
- [Original source tarball](https://archive.ubuntu.com/ubuntu/pool/main/n/nss/nss_3.98.orig.tar.gz) — SHA-256 `f549cc33d35c0601674bfacf7c6ad683c187595eb4125b423238d3e9aa4209ce`.
- [Ubuntu packaging and patch series](https://snapshot.ubuntu.com/ubuntu/20261022T080000Z/pool/main/n/nss/nss_3.98-1ubuntu0.2.debian.tar.xz) — SHA-256 `d8cb6be32ece85f9277ae48432731f7d4763668415ce1865c191659d673153c4`.

Run `dpkg-source -x nss_3.98-1ubuntu0.2.dsc` to unpack the source and apply `debian/patches/series`. These downloads are for recipients obtaining source; CI does not fetch them.
