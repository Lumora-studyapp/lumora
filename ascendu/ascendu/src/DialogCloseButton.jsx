import { forwardRef } from "react";

export default forwardRef(function DialogCloseButton(props, ref) {
  return (
    <button {...props} ref={ref} type="button" className="lumora-dialog-close">
      <span className="lumora-cross" aria-hidden="true"/>
    </button>
  );
});
