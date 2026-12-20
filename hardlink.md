```sh

/bin/bash bash/hardlink/hardlink.sh hardlink.md --gitignore .gitignore
/bin/bash bash/hardlink/hardlink.sh --help

```

Arrows (spaces around the arrow are required):

- SOURCE ->|~>|~~> TARGET
- where SOURSE|TARGET can be ./test/log || "./test/log" || [whatever](./test/my file.log)
- `->` hardlink (files only)
- `~>` relative symlink (file or directory)
- `~~>` absolute symlink (file or directory)
- directories have to end with / in SOURCE

<!-- prettier-ignore-start -->
[reset.sh](test/reset.sh) -> [label b](~/agentstudio-demo/reset.sh)
<!-- prettier-ignore-end -->

