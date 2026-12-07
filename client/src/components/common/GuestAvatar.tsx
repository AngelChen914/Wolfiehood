/**
 * GuestAvatar.tsx
 *
 * A ? in a red circle.
 */

export default function GuestAvatar(){
    return (
        <span aria-hidden="true"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-sbu-red-dark text-[1.125rem] font-bold text-sbu-white"> 
              ?
        </span>
    );
}
